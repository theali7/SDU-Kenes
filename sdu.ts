// "Connect SDU" through SDU Platform, an independent service that is not run by SDU University.
// The contract, its sources and what is still unverified: docs/sdu-platform.md.
import { texts, type Lang } from "./locales"

export type SduEnv = {
  SDU_PLATFORM_ENABLED?: string; SDU_PLATFORM_URL?: string
  SDU_PLATFORM_CLIENT_ID?: string; SDU_PLATFORM_TOKEN_KEY?: string
}
export type Sdu = { url: string; clientId: string; key: string; redirectUri: string }
export type SduData = "profile" | "schedule" | "transcript"
type Row = Record<string, unknown>
export type SduResult = { profile: Row } | { schedule: Row[] } | { transcript: Row[] }
export type SduProblem = "unavailable" | "reconnect" | "permission" | "signIn" | "wait"

const callbackPath = "/oauth/sdu/callback"
const scopes = ["profile:read", "schedule:read", "transcript:read"]
const lifetime = 10 * 60_000
const isLocal = (host: string) => host === "localhost" || host === "127.0.0.1"

// Off unless it is switched on and fully configured. The provider must be a public HTTPS
// service; a local mock is accepted only while the bot itself runs on this computer.
export function sduConfig(env: SduEnv, requestUrl: string): Sdu | undefined {
  const { SDU_PLATFORM_ENABLED, SDU_PLATFORM_URL, SDU_PLATFORM_CLIENT_ID, SDU_PLATFORM_TOKEN_KEY } = env
  if (SDU_PLATFORM_ENABLED !== "true" || !SDU_PLATFORM_URL || !SDU_PLATFORM_CLIENT_ID || !SDU_PLATFORM_TOKEN_KEY) return
  if (!URL.canParse(SDU_PLATFORM_URL) || !/^[A-Za-z0-9+/]{43}=$/.test(SDU_PLATFORM_TOKEN_KEY)) return
  const provider = new URL(SDU_PLATFORM_URL), bot = new URL(requestUrl)
  const isPublic = provider.protocol === "https:" && /\.[a-z]{2,}$/.test(provider.hostname)
  if (!isPublic && !(isLocal(provider.hostname) && isLocal(bot.hostname))) return
  if (provider.href !== provider.origin + "/") return
  return { url: provider.origin, clientId: SDU_PLATFORM_CLIENT_ID, key: SDU_PLATFORM_TOKEN_KEY, redirectUri: bot.origin + callbackPath }
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0))
const base64url = (bytes: Uint8Array) => toBase64(bytes).replaceAll("+","-").replaceAll("/","_").replaceAll("=","")
const randomKey = () => base64url(crypto.getRandomValues(new Uint8Array(32)))
const hash = async (value: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))

// AES-GCM. The Telegram ID is authenticated too, so a value copied into another user's row
// cannot be decrypted there.
const aes = (sdu: Sdu) => crypto.subtle.importKey("raw", fromBase64(sdu.key), "AES-GCM", false, ["encrypt", "decrypt"])
const params = (iv: Uint8Array, telegramId: number) =>
  ({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("sdu:" + telegramId) })

async function encrypt(sdu: Sdu, telegramId: number, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(params(iv, telegramId), await aes(sdu), new TextEncoder().encode(value))
  return toBase64(iv) + "." + toBase64(new Uint8Array(data))
}

async function decrypt(sdu: Sdu, telegramId: number, value: string) {
  const [iv, data] = value.split(".").map(fromBase64)
  return new TextDecoder().decode(await crypto.subtle.decrypt(params(iv, telegramId), await aes(sdu), data))
}

// Carries only a fixed reason, never what the provider answered.
class ProviderError extends Error {
  constructor(readonly problem: SduProblem) { super(problem) }
}

async function call(sdu: Sdu, path: string, { form, token, timeout = 10_000 }: { form?: Record<string, string>; token?: string; timeout?: number } = {}) {
  let response: Response
  try {
    response = await fetch(sdu.url + path, {
      method: form ? "POST" : "GET",
      body: form && new URLSearchParams(form),
      headers: { Accept: "application/json", ...(token && { Authorization: "Bearer " + token }) },
      redirect: "manual",
      signal: AbortSignal.timeout(timeout)
    })
  } catch {
    throw new ProviderError("unavailable")
  }
  if (response.ok) return response
  await response.body?.cancel()
  const problems: Record<number, SduProblem> = { 401: "reconnect", 403: "permission", 409: "signIn", 429: "wait" }
  throw new ProviderError(problems[response.status] ?? "unavailable")
}

async function callJson(...args: Parameters<typeof call>) {
  const response = await call(...args)
  const data = await response.json<Row>().catch(() => null)
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ProviderError("unavailable")
  return data
}

// The provider reads SDU live, which can be slow.
async function readLive(sdu: Sdu, token: string, kind: SduData) {
  const data = await callJson(sdu, "/api/integrations/v1/" + kind, { token, timeout: 40_000 })
  if (data.source !== "live_sdu" || !data.fetched_at) throw new ProviderError("unavailable")
  return data
}

function readIdentity(profile: Row) {
  const { student_id: id, fullname } = profile
  if (!["string", "number"].includes(typeof id) || !String(id).trim() || String(id).length > 80) throw new ProviderError("unavailable")
  return { id: String(id), name: typeof fullname === "string" ? fullname : "" }
}

export async function sduConnected(db: D1Database, telegramId: number) {
  try {
    return await db.prepare("SELECT 1 AS found FROM sdu_connections WHERE telegram_id=? AND expires_at>?")
      .bind(telegramId, Date.now()).first("found") !== null
  } catch (e) {
    // Menus must keep working if the code is deployed before the D1 migration.
    if (e instanceof Error && e.message.includes("no such table")) return false
    throw e
  }
}

const queueAttempt = `INSERT INTO sdu_revocations (telegram_id,token_enc,expires_at)
  SELECT telegram_id, token_enc, token_expires_at FROM sdu_attempts WHERE token_enc IS NOT NULL AND `
const queueConnection = `INSERT INTO sdu_revocations (telegram_id,token_enc,expires_at)
  SELECT telegram_id, token_enc, expires_at FROM sdu_connections WHERE `

// Returns the provider's consent page, or null while the provider is unavailable.
export async function startSdu(db: D1Database, telegramId: number, sdu: Sdu) {
  try {
    const metadata = await callJson(sdu, "/.well-known/oauth-authorization-server")
    if (metadata.issuer !== sdu.url || metadata.authorization_endpoint !== sdu.url + "/oauth/authorize" ||
        metadata.token_endpoint !== sdu.url + "/oauth/token" || metadata.revocation_endpoint !== sdu.url + "/oauth/revoke")
      throw new ProviderError("unavailable")
  } catch (e) {
    if (e instanceof ProviderError) return null
    throw e
  }
  const state = randomKey(), verifier = randomKey()
  await db.batch([
    db.prepare(queueAttempt + "telegram_id=?").bind(telegramId),
    db.prepare("INSERT OR REPLACE INTO sdu_attempts (telegram_id,state_hash,verifier_enc,expires_at) VALUES (?,?,?,?)")
      .bind(telegramId, await hash(state), await encrypt(sdu, telegramId, verifier), Date.now() + lifetime)
  ])
  return sdu.url + "/oauth/authorize?" + new URLSearchParams({
    response_type: "code",
    client_id: sdu.clientId,
    redirect_uri: sdu.redirectUri,
    scope: scopes.join(" "),
    state,
    code_challenge: await hash(verifier),
    code_challenge_method: "S256"
  })
}

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }
const page = (text: string, status: number) =>
  new Response(text, { status, headers: { ...noStore, "Content-Type": "text/plain; charset=utf-8" } })

// The page that the provider returns to. Returns nothing for any other address.
export async function sduPage(request: Request, db: D1Database, sdu: Sdu): Promise<Response | undefined> {
  const url = new URL(request.url)
  if (url.pathname !== callbackPath || request.method !== "GET") return
  const stateHash = await hash(url.searchParams.get("state") ?? "")
  const attempt = await db.prepare(`SELECT telegram_id, verifier_enc, lang FROM sdu_attempts
    LEFT JOIN users ON users.id=telegram_id WHERE state_hash=?`)
    .bind(stateHash).first<{ telegram_id: number; verifier_enc: string; lang: Lang | null }>()
  const t = texts[attempt?.lang ?? "kk"].sdu
  // Only one request can mark the state as used, even if several arrive together.
  const { meta } = await db.prepare("UPDATE sdu_attempts SET used=1 WHERE state_hash=? AND used=0 AND expires_at>?")
    .bind(stateHash, Date.now()).run()
  if (!attempt || !meta.changes) return page(t.expired, 400)
  const code = url.searchParams.get("code"), id = attempt.telegram_id
  if (url.searchParams.has("error") || !code) return page(t.declined, 400)

  let tokenEnc: string | undefined, tokenExpiresAt = 0
  try {
    const result = await callJson(sdu, "/oauth/token", { form: {
      grant_type: "authorization_code", code, client_id: sdu.clientId, redirect_uri: sdu.redirectUri,
      code_verifier: await decrypt(sdu, id, attempt.verifier_enc)
    } })
    const { access_token: token, expires_in: seconds } = result
    if (typeof token !== "string" || !token) throw new ProviderError("unavailable")
    // From here on, a token that is not kept must be revoked.
    tokenEnc = await encrypt(sdu, id, token)
    const valid = Number.isInteger(seconds) && Number(seconds) > 0 && Number(seconds) <= 366 * 86400
    tokenExpiresAt = Date.now() + (valid ? Number(seconds) : 366 * 86400) * 1000
    if (!valid || String(result.token_type).toLowerCase() !== "bearer" || typeof result.scope !== "string")
      throw new ProviderError("unavailable")
    const granted = scopes.filter(s => (result.scope as string).split(" ").includes(s))
    if (!granted.includes("profile:read")) throw new ProviderError("permission")
    const identity = readIdentity(await readLive(sdu, token, "profile"))

    const confirmCode = randomKey()
    const saved = await db.prepare(`UPDATE sdu_attempts
      SET code_hash=?, identity_enc=?, token_enc=?, scopes=?, token_expires_at=?, expires_at=? WHERE state_hash=?`)
      .bind(await hash(confirmCode), await encrypt(sdu, id, JSON.stringify(identity)), tokenEnc, granted.join(" "),
        tokenExpiresAt, Date.now() + lifetime, stateHash).run()
    // Meanwhile the student started again or disconnected.
    if (!saved.meta.changes) throw new ProviderError("unavailable")
    return new Response(null, { status: 303, headers: { ...noStore, Location: "https://t.me/sdu_kenes_bot?start=s_" + confirmCode } })
  } catch (e) {
    if (tokenEnc) {
      await db.prepare("INSERT INTO sdu_revocations (telegram_id,token_enc,expires_at) VALUES (?,?,?)").bind(id, tokenEnc, tokenExpiresAt).run()
      await revokePending(db, sdu, id)
    }
    if (!(e instanceof ProviderError)) throw e
    return page(e.problem === "permission" ? t.permission : t.unavailable, 502)
  }
}

// Opening the one-time link shows whose account it is. Nothing is connected yet.
export async function sduIdentity(db: D1Database, telegramId: number, code: string, sdu: Sdu) {
  const attempt = await db.prepare("SELECT telegram_id, identity_enc FROM sdu_attempts WHERE code_hash=? AND expires_at>?")
    .bind(await hash(code), Date.now()).first<{ telegram_id: number; identity_enc: string }>()
  if (!attempt) return null
  if (attempt.telegram_id !== telegramId) {
    // The sign-in link was passed to someone else, so this authorization cannot be trusted.
    await cancelSdu(db, attempt.telegram_id, sdu)
    return null
  }
  return JSON.parse(await decrypt(sdu, telegramId, attempt.identity_enc)) as { id: string; name: string }
}

export async function confirmSdu(db: D1Database, telegramId: number, code: string, sdu: Sdu) {
  const where = "telegram_id=? AND code_hash=? AND expires_at>?"
  const values = [telegramId, await hash(code), Date.now()]
  const [, saved] = await db.batch([
    // A new connection replaces the old one, whose token is then no longer needed.
    db.prepare(queueConnection + `telegram_id IN (SELECT telegram_id FROM sdu_attempts WHERE ${where})`).bind(...values),
    db.prepare(`INSERT OR REPLACE INTO sdu_connections (telegram_id,token_enc,scopes,expires_at,connected_at)
      SELECT telegram_id, token_enc, scopes, token_expires_at, ? FROM sdu_attempts WHERE ${where}`).bind(Date.now(), ...values),
    db.prepare("DELETE FROM sdu_attempts WHERE " + where).bind(...values)
  ])
  await revokePending(db, sdu, telegramId)
  return saved.meta.changes > 0
}

// Forgets an unfinished attempt and keeps an existing connection.
export async function cancelSdu(db: D1Database, telegramId: number, sdu?: Sdu) {
  await db.batch([
    db.prepare(queueAttempt + "telegram_id=?").bind(telegramId),
    db.prepare("DELETE FROM sdu_attempts WHERE telegram_id=?").bind(telegramId)
  ])
  if (sdu) await revokePending(db, sdu, telegramId)
}

export async function disconnectSdu(db: D1Database, telegramId: number, sdu?: Sdu) {
  await db.batch([
    db.prepare(queueConnection + "telegram_id=?").bind(telegramId),
    db.prepare("DELETE FROM sdu_connections WHERE telegram_id=?").bind(telegramId)
  ])
  await cancelSdu(db, telegramId, sdu)
}

async function revokePending(db: D1Database, sdu: Sdu, telegramId?: number) {
  const { results } = await db.prepare(`SELECT id, telegram_id, token_enc, expires_at FROM sdu_revocations
    WHERE telegram_id=? OR ? IS NULL ORDER BY id LIMIT 20`).bind(telegramId ?? null, telegramId ?? null)
    .all<{ id: number; telegram_id: number; token_enc: string; expires_at: number }>()
  for (const row of results) {
    try {
      if (row.expires_at > Date.now())
        await (await call(sdu, "/oauth/revoke", { form: { token: await decrypt(sdu, row.telegram_id, row.token_enc) } })).body?.cancel()
      await db.prepare("DELETE FROM sdu_revocations WHERE id=?").bind(row.id).run()
    } catch {
      // The row stays, and the hourly cleanup tries again.
      console.error("SDU Platform token was not revoked")
    }
  }
}

// Hourly: revokes tokens of abandoned attempts and retries failed revocations.
export async function cleanUpSdu(db: D1Database, sdu: Sdu) {
  const now = Date.now()
  await db.batch([
    db.prepare(queueAttempt + "expires_at<=?").bind(now),
    db.prepare("DELETE FROM sdu_attempts WHERE expires_at<=?").bind(now),
    db.prepare("DELETE FROM sdu_connections WHERE expires_at<=?").bind(now)
  ])
  await revokePending(db, sdu)
}

// Reads the sender's own data. The provider takes the student only from the token.
export async function readSdu(db: D1Database, telegramId: number, kind: SduData, sdu: Sdu): Promise<SduResult | SduProblem> {
  const connection = await db.prepare("SELECT token_enc, scopes FROM sdu_connections WHERE telegram_id=? AND expires_at>?")
    .bind(telegramId, Date.now()).first<{ token_enc: string; scopes: string }>()
  if (!connection) return "reconnect"
  if (!connection.scopes.split(" ").includes(kind + ":read")) return "permission"
  try {
    const data = await readLive(sdu, await decrypt(sdu, telegramId, connection.token_enc), kind)
    if (kind === "profile") return { profile: { ...data, ...readIdentity(data) } }
    const rows = kind === "schedule" ? data.schedule : data.courses
    if (!Array.isArray(rows) || rows.length > 1000 || !rows.every(r => r && typeof r === "object")) return "unavailable"
    return kind === "schedule" ? { schedule: rows } : { transcript: rows }
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e
    // The provider no longer accepts this token, so the account is not connected any more.
    if (e.problem === "reconnect")
      await db.prepare("DELETE FROM sdu_connections WHERE telegram_id=? AND token_enc=?").bind(telegramId, connection.token_enc).run()
    return e.problem
  }
}
