import { texts, type Lang, type Provider } from "./locales"

// Moodle can confirm a student's account in two official ways. SDU must enable one of them:
// - LTI 1.3, built into Moodle 4.5: the bot is registered as an external tool. Moodle signs
//   a one-time statement about the signed-in student (mod/lti/auth.php in the Moodle source).
// - OAuth 2, built into Moodle 5.3 and later (public/lib/classes/route/oauth2.php).
// Both start from a button in the bot and end the same way: a one-time link opens the bot, and
// only the Telegram user who started can finish. A link forwarded to someone else therefore
// cannot attach their account. Passwords and Moodle tokens are never stored.
export type MoodleEnv = {
  MOODLE_LTI_LAUNCH_URL?: string; MOODLE_LTI_CLIENT_ID?: string; MOODLE_LTI_DEPLOYMENT_ID?: string
  MOODLE_URL?: string; MOODLE_CLIENT_ID?: string; MOODLE_CLIENT_SECRET?: string
}
type Lti = { method: "lti"; site: string; launchUrl: string; clientId: string; deploymentId: string; origin: string }
type OAuth = { method: "oauth"; url: string; clientId: string; clientSecret: string; redirectUri: string }
export type Moodle = Lti | OAuth

const callbackPath = "/oauth/moodle/callback"
const ltiPath = "/lti/moodle/"
const scope = "core_user:user:read:self"
const lifetime = 10 * 60_000

// Linking stays off until the university registers the bot and every value is set.
export function moodleConfig(env: MoodleEnv, requestUrl: string): Moodle | undefined {
  const { MOODLE_LTI_LAUNCH_URL, MOODLE_LTI_CLIENT_ID, MOODLE_LTI_DEPLOYMENT_ID } = env
  const site = MOODLE_LTI_LAUNCH_URL?.match(/^(https:\/\/.+)\/mod\/lti\/launch\.php\?id=\d+$/)?.[1]
  if (site && MOODLE_LTI_CLIENT_ID && MOODLE_LTI_DEPLOYMENT_ID) return {
    method: "lti", site, launchUrl: MOODLE_LTI_LAUNCH_URL!, clientId: MOODLE_LTI_CLIENT_ID,
    deploymentId: MOODLE_LTI_DEPLOYMENT_ID, origin: new URL(requestUrl).origin
  }
  const { MOODLE_URL, MOODLE_CLIENT_ID, MOODLE_CLIENT_SECRET } = env
  if (!MOODLE_URL?.startsWith("https://") || !MOODLE_CLIENT_ID || !MOODLE_CLIENT_SECRET) return
  return {
    method: "oauth",
    url: MOODLE_URL.replace(/\/+$/, ""),
    clientId: MOODLE_CLIENT_ID,
    clientSecret: MOODLE_CLIENT_SECRET,
    redirectUri: new URL(callbackPath, requestUrl).href
  }
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","")
const randomKey = () => base64url(crypto.getRandomValues(new Uint8Array(32)))
const hash = async (value: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))

export async function connectedAccounts(db: D1Database, telegramId: number) {
  try {
    const { results } = await db.prepare("SELECT provider FROM accounts WHERE telegram_id=?").bind(telegramId).all<{ provider: Provider }>()
    return results.map(r => r.provider)
  } catch (e) {
    // Menus must keep working if the code is deployed before the D1 migration.
    if (e instanceof Error && e.message.includes("no such table")) return []
    throw e
  }
}

export async function disconnect(db: D1Database, telegramId: number, provider: Provider) {
  // An unfinished attempt must not restore the account after it was disconnected.
  await db.prepare("DELETE FROM connect_requests WHERE telegram_id=? AND provider=?").bind(telegramId, provider).run()
  await db.prepare("DELETE FROM accounts WHERE telegram_id=? AND provider=?").bind(telegramId, provider).run()
}

export async function startMoodle(db: D1Database, telegramId: number, moodle: Moodle) {
  const state = randomKey(), verifier = randomKey()
  await db.prepare("DELETE FROM connect_requests WHERE expires_at<=?").bind(Date.now()).run()
  await db.prepare("INSERT OR REPLACE INTO connect_requests (telegram_id,provider,key_hash,verifier,expires_at) VALUES (?,'moodle',?,?,?)")
    .bind(telegramId, await hash(state), verifier, Date.now() + lifetime).run()
  // With LTI, the "verifier" is the nonce that Moodle must repeat in its signed answer.
  if (moodle.method === "lti") return `${moodle.origin}${ltiPath}start?state=${state}`
  return `${moodle.url}/oauth2/authorize?` + new URLSearchParams({
    response_type: "code",
    client_id: moodle.clientId,
    redirect_uri: moodle.redirectUri,
    scope,
    state,
    code_challenge: await hash(verifier),
    code_challenge_method: "S256"
  })
}

export async function finishConnect(db: D1Database, telegramId: number, code: string): Promise<Provider | null> {
  const key = await hash(code)
  // REPLACE also moves a Moodle account that was linked to another Telegram user:
  // its owner has just signed in and confirmed.
  const { meta } = await db.prepare(`INSERT OR REPLACE INTO accounts
    SELECT telegram_id, provider, external_id, ? FROM connect_requests
    WHERE key_hash=? AND telegram_id=? AND external_id IS NOT NULL AND expires_at>?`)
    .bind(Date.now(), key, telegramId, Date.now()).run()
  return meta.changes > 0
    ? db.prepare("SELECT provider FROM connect_requests WHERE key_hash=?").bind(key).first<Provider>("provider")
    : null
}

// Called after the reply was sent, so a retried Telegram update still succeeds.
export async function forgetCode(db: D1Database, code: string) {
  await db.prepare("DELETE FROM connect_requests WHERE key_hash=?").bind(await hash(code)).run()
}

// The access token comes directly from Moodle over TLS. Moodle only accepts it together
// with the ID of its own user, so a successful answer confirms the account.
async function oauthUserId(moodle: OAuth, code: string, verifier: string) {
  const post = (path: string, fields: Record<string, string>) => fetch(moodle.url + path, {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ client_id: moodle.clientId, client_secret: moodle.clientSecret, ...fields })
  })
  const response = await post("/oauth2/token", {
    grant_type: "authorization_code", code, redirect_uri: moodle.redirectUri, code_verifier: verifier
  })
  if (!response.ok) throw new Error("token")
  const tokens = await response.json<{ access_token: string; refresh_token?: string }>()
  try {
    const payload = tokens.access_token.split(".")[1].replaceAll("-","+").replaceAll("_","/")
    const id = String(JSON.parse(atob(payload)).sub)
    if (!/^[1-9]\d*$/.test(id)) throw new Error("subject")
    const check = await fetch(`${moodle.url}/api/rest/v2/user/${id}/preferences`, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" }
    })
    await check.body?.cancel()
    if (!check.ok) throw new Error("account")
    return id
  } finally {
    // Revoking the refresh token also revokes its access token.
    await post("/oauth2/revoke", { token: tokens.refresh_token ?? tokens.access_token })
      .then(r => { if (!r.ok) throw new Error() })
      .catch(() => console.error("Moodle token was not revoked"))
  }
}

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }
const redirect = (location: string, headers = {}) =>
  new Response(null, { status: 303, headers: { ...noStore, ...headers, Location: location } })
const fail = (lang: Lang, status: number) => new Response(texts[lang].connectFailed, {
  status, headers: { ...noStore, "Content-Type": "text/plain; charset=utf-8" }
})

// Handles the browser pages of both methods. Returns nothing for any other address.
export async function moodlePage(request: Request, db: D1Database, moodle: Moodle): Promise<Response | undefined> {
  const url = new URL(request.url)
  if (moodle.method === "oauth") {
    if (url.pathname !== callbackPath || request.method !== "GET") return
    const code = url.searchParams.get("code")
    return finishSignIn(db, url.searchParams.get("state"),
      async verifier => code ? oauthUserId(moodle, code, verifier) : null)
  }

  const cookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-moodle=([\w-]{43})(?:;|$)/)?.[1]
  const page = request.method + " " + url.pathname
  if (page === `GET ${ltiPath}start`) {
    const state = url.searchParams.get("state") ?? ""
    if (!/^[\w-]{43}$/.test(state)) return fail("kk", 400)
    // Moodle returns with cross-site POST requests, so the cookie must be SameSite=None.
    return redirect(moodle.launchUrl, {
      "Set-Cookie": `__Host-moodle=${state}; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=${lifetime / 1000}`
    })
  }
  if (page === `POST ${ltiPath}login`) {
    const form = new URLSearchParams(await request.text())
    const pending = cookie && await db.prepare("SELECT verifier FROM connect_requests WHERE key_hash=? AND expires_at>?")
      .bind(await hash(cookie), Date.now()).first<string>("verifier")
    // Without the cookie the tool was opened in Moodle directly, not from the bot.
    if (!pending || form.get("iss") !== moodle.site || form.get("client_id") !== moodle.clientId) return fail("kk", 400)
    return redirect(`${moodle.site}/mod/lti/auth.php?` + new URLSearchParams({
      scope: "openid",
      response_type: "id_token",
      response_mode: "form_post",
      prompt: "none",
      client_id: moodle.clientId,
      redirect_uri: moodle.origin + ltiPath + "launch",
      login_hint: form.get("login_hint") ?? "",
      lti_message_hint: form.get("lti_message_hint") ?? "",
      state: cookie,
      nonce: pending
    }))
  }
  if (page === `POST ${ltiPath}launch`) {
    const form = new URLSearchParams(await request.text())
    const state = form.get("state"), token = form.get("id_token")
    if (!cookie || state !== cookie) return fail("kk", 400)
    return finishSignIn(db, state, async nonce => token ? ltiUserId(moodle, token, nonce) : null)
  }
}

const fromBase64url = (value: string) =>
  Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")), c => c.charCodeAt(0))
const decode = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64url(part)))

// Checks the signature and every claim that ties the statement to this bot and this attempt.
async function ltiUserId(moodle: Lti, token: string, nonce: string) {
  const [header, payload, signature] = token.split(".")
  const { alg, kid } = decode(header)
  if (alg !== "RS256") throw new Error("algorithm")
  const response = await fetch(moodle.site + "/mod/lti/certs.php", { redirect: "manual", signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error("keys")
  const { keys } = await response.json<{ keys: (JsonWebKey & { kid: string })[] }>()
  const jwk = keys.find(k => k.kid === kid)
  if (!jwk) throw new Error("key")
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, algorithm, false, ["verify"])
  if (!await crypto.subtle.verify(algorithm, key, fromBase64url(signature), new TextEncoder().encode(header + "." + payload)))
    throw new Error("signature")
  const claims = decode(payload), prefix = "https://purl.imsglobal.org/spec/lti/claim/"
  if (claims.iss !== moodle.site || claims.aud !== moodle.clientId || claims.nonce !== nonce ||
      !(claims.exp * 1000 > Date.now()) || claims[prefix + "deployment_id"] !== moodle.deploymentId ||
      claims[prefix + "message_type"] !== "LtiResourceLinkRequest") throw new Error("claims")
  const id = String(claims.sub)
  if (!/^[1-9]\d*$/.test(id)) throw new Error("subject")
  return id
}

// "confirm" asks Moodle who signed in, and returns null if the student declined.
async function finishSignIn(db: D1Database, state: string | null, confirm: (verifier: string) => Promise<string | null>) {
  // Deleting the row makes the state single-use, even for parallel requests.
  const request = await db.prepare(`DELETE FROM connect_requests
    WHERE key_hash=? AND provider='moodle' AND verifier IS NOT NULL AND expires_at>? RETURNING telegram_id, verifier`)
    .bind(await hash(state ?? ""), Date.now()).first<{ telegram_id: number; verifier: string }>()
  if (!request) return fail("kk", 400)
  const lang = await db.prepare("SELECT lang FROM users WHERE id=?").bind(request.telegram_id).first<Lang>("lang") ?? "kk"

  let userId: string | null
  try {
    userId = await confirm(request.verifier)
  } catch {
    console.error("Moodle did not confirm the account")
    return fail(lang, 502)
  }
  if (!userId) return fail(lang, 400)
  const key = randomKey()
  await db.prepare("INSERT OR REPLACE INTO connect_requests (telegram_id,provider,key_hash,external_id,expires_at) VALUES (?,'moodle',?,?,?)")
    .bind(request.telegram_id, await hash(key), userId, Date.now() + lifetime).run()
  return redirect("https://t.me/sdu_kenes_bot?start=c_" + key)
}
