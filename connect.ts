import { texts, type Lang, type Provider } from "./locales"

// Linking uses the OAuth 2 server built into Moodle 5.3 and later
// (public/lib/classes/route/oauth2.php in the Moodle source):
// 1. The button opens Moodle's own sign-in and consent page (Authorization Code + PKCE).
// 2. Moodle returns to the callback, and Moodle itself confirms whose account it is.
// 3. A one-time link opens the bot. Only the Telegram user who started can finish, so
//    a sign-in link forwarded to someone else cannot attach their account.
// Moodle tokens are revoked right after step 2 and are never stored.
export type MoodleEnv = { MOODLE_URL?: string; MOODLE_CLIENT_ID?: string; MOODLE_CLIENT_SECRET?: string }
export type Moodle = { url: string; clientId: string; clientSecret: string; redirectUri: string }

export const callbackPath = "/oauth/moodle/callback"
const scope = "core_user:user:read:self"
const lifetime = 10 * 60_000

// Moodle stays off until the university registers the bot and every value is set.
export function moodleConfig(env: MoodleEnv, requestUrl: string): Moodle | undefined {
  const { MOODLE_URL, MOODLE_CLIENT_ID, MOODLE_CLIENT_SECRET } = env
  if (!MOODLE_URL?.startsWith("https://") || !MOODLE_CLIENT_ID || !MOODLE_CLIENT_SECRET) return
  return {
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
  const { results } = await db.prepare("SELECT provider FROM accounts WHERE telegram_id=?").bind(telegramId).all<{ provider: Provider }>()
  return results.map(r => r.provider)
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
async function confirmedUserId(moodle: Moodle, code: string, verifier: string) {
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

export async function moodleCallback(url: URL, db: D1Database, moodle: Moodle) {
  const fail = (lang: Lang, status: number) => new Response(texts[lang].connectFailed, {
    status, headers: { ...noStore, "Content-Type": "text/plain; charset=utf-8" }
  })
  // Deleting the row makes the state single-use, even for parallel requests.
  const request = await db.prepare(`DELETE FROM connect_requests
    WHERE key_hash=? AND provider='moodle' AND verifier IS NOT NULL AND expires_at>? RETURNING telegram_id, verifier`)
    .bind(await hash(url.searchParams.get("state") ?? ""), Date.now()).first<{ telegram_id: number; verifier: string }>()
  if (!request) return fail("kk", 400)
  const lang = await db.prepare("SELECT lang FROM users WHERE id=?").bind(request.telegram_id).first<Lang>("lang") ?? "kk"
  const code = url.searchParams.get("code")
  if (!code) return fail(lang, 400) // The student declined, or Moodle reported an error.

  let userId: string
  try {
    userId = await confirmedUserId(moodle, code, request.verifier)
  } catch {
    console.error("Moodle did not confirm the account")
    return fail(lang, 502)
  }
  const key = randomKey()
  await db.prepare("INSERT OR REPLACE INTO connect_requests (telegram_id,provider,key_hash,external_id,expires_at) VALUES (?,'moodle',?,?,?)")
    .bind(request.telegram_id, await hash(key), userId, Date.now() + lifetime).run()
  return new Response(null, { status: 302, headers: { ...noStore, Location: "https://t.me/sdu_kenes_bot?start=c_" + key } })
}
