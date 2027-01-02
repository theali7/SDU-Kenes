import test from "node:test"
import assert from "node:assert/strict"
import worker from "./worker.ts"
import { cleanUpSdu, sduConfig } from "./sdu.ts"
import { texts } from "./locales.ts"
import { startMock } from "./dev/mock-sdu.mjs"
import { setup } from "./test-setup.mjs"

const bot1 = "http://127.0.0.1:8787", key = Buffer.alloc(32, 7).toString("base64")
const all = "profile:read schedule:read transcript:read"
const t = texts.en.sdu
const text = call => call[0] === "sendMessage" ? call[2] : call[3]
const rows = call => (call[0] === "sendMessage" ? call[3] : call[4]).reply_markup?.inline_keyboard ?? []
const last = calls => calls.at(-1)

// One bot database, one mock provider and as many Telegram users as a test needs.
async function start(ctx) {
  const mock = await startMock({ redirectUri: bot1 + "/oauth/sdu/callback" })
  ctx.after(() => mock.close())
  const logged = []
  ctx.mock.method(console, "error", (...args) => logged.push(args.join(" ")))
  const env = { SDU_PLATFORM_ENABLED: "true", SDU_PLATFORM_URL: mock.url, SDU_PLATFORM_CLIENT_ID: "local-bot", SDU_PLATFORM_TOKEN_KEY: key }
  const sdu = sduConfig(env, bot1 + "/telegram")
  const bot = setup({}, { sdu })
  bot.sql.exec("INSERT INTO users VALUES (1,'en'),(2,'en')")
  const as = id => {
    const chat = { id, type: "private" }
    return {
      send: m => { bot.from.id = id; return bot.send(m, chat) },
      click: d => { bot.from.id = id; return bot.click(d, chat) }
    }
  }
  const visit = url => worker.fetch(new Request(url), { ...env, DB: bot.db })
  const s = {
    mock, env, sdu, bot, as, visit, logged,
    count: table => bot.sql.prepare("SELECT count(*) n FROM " + table).get().n,
    link: async id => rows(last(await as(id).click("link:mysdu:wcu")))[0][0].url,
    // Signs in at the provider and returns the message that the one-time link sends to the bot.
    authorize: async (id, student) => {
      const response = await visit(mock.decide(new URL(await s.link(id)).search, student))
      assert.equal(response.status, 303)
      const link = new URL(response.headers.get("location"))
      assert.equal(link.origin + link.pathname, "https://t.me/sdu_kenes_bot")
      assert.match(link.searchParams.get("start"), /^s_[\w-]{43}$/)
      return "/start " + link.searchParams.get("start")
    },
    connect: async (id, student) => {
      const question = last(await as(id).send(await s.authorize(id, student)))
      return as(id).click(rows(question)[0][0].callback_data)
    }
  }
  return s
}

test("consent names the provider and data, and asks only for the needed scopes", async ctx => {
  const s = await start(ctx)
  const [screen] = (await s.as(1).click("go:wcu")).filter(c => c[0] === "editMessageText")
  assert.deepEqual(rows(screen).map(r => r[0].text), [texts.en.buttons.openPortal, t.connect, texts.en.buttons.back])
  assert.equal(rows(screen)[0][0].url, "https://my.sdu.edu.kz/")
  for (const lang of ["kk", "ru", "en"]) {
    await s.as(1).click("lang:" + lang)
    const consent = last(await s.as(1).click("link:mysdu:wcu")), url = new URL(rows(consent)[0][0].url)
    assert.ok(text(consent).includes(url.host) && !text(consent).includes("{"))
    const q = Object.fromEntries(url.searchParams)
    assert.equal(q.scope, all)
    assert.equal(q.redirect_uri, bot1 + "/oauth/sdu/callback")
    assert.equal(q.code_challenge_method, "S256")
    assert.deepEqual(Object.keys(q).sort(), ["client_id", "code_challenge", "code_challenge_method", "redirect_uri", "response_type", "scope", "state"])
  }
  assert.equal(s.count("sdu_attempts"), 1)
})

test("a student links, sees their own data and disconnects", async ctx => {
  const s = await start(ctx)
  s.bot.sql.exec("INSERT INTO accounts VALUES (1,'moodle','77',0)")
  const code = await s.authorize(1, "aru")
  // Signing in is not enough: the same user still has to confirm in Telegram.
  assert.ok(text(last(await s.as(1).send("/profile"))).includes("MySDU — Not connected"))
  const question = last(await s.as(1).send(code))
  assert.ok(text(question).includes("Aru Synthetic") && text(question).includes("TEST-001"))
  assert.equal(s.count("sdu_connections"), 0)
  const yes = rows(question)[0][0].callback_data
  assert.ok(Buffer.byteLength(yes) <= 64)
  assert.equal(text(last(await s.as(1).click(yes))), t.done)
  assert.equal(text(last(await s.as(1).click(yes))), t.done) // A retried update.
  assert.equal(s.count("sdu_connections"), 1)
  assert.equal(s.count("sdu_attempts"), 0)

  const profile = last(await s.as(1).send("/profile"))
  assert.ok(text(profile).includes("MySDU — Connected") && text(profile).includes("Moodle — Connected"))
  assert.deepEqual(rows(profile)[0].map(b => b.text), ["Profile", "Schedule", "Transcript"])

  const shown = async kind => {
    const edits = (await s.as(1).click(`sdu:${kind}:wp`)).filter(c => c[0] === "editMessageText")
    assert.equal(text(edits[0]), t.loading)
    return text(last(edits))
  }
  assert.equal(await shown("profile"), "<b>Profile</b>\n\nName: Aru Synthetic\nStudent number: TEST-001\nEmail: test-001@example.invalid")
  assert.equal(await shown("schedule"), `<b>Schedule</b>

<b>Monday</b>
08:30–09:20 TST 101 Invented &lt;Algebra&gt;, Lecture, Room: Block X X101, Teacher A
09:30–10:20 TST 103 Invented Writing, Online

<b>Tuesday</b>
14:30–15:20 TST 102 Invented Networks, Practice, Room: X202, Teacher B

<b>Day not given</b>
TST 104 Invented Project`)
  assert.equal(await shown("transcript"), `<b>Transcript</b>

<b>Semester 1</b>
TST 101 Invented &lt;Algebra&gt; — A 96%, 6 credits

<b>Semester 2</b>
TST 102 Invented Networks — B+ 87%, 5 credits
TST 103 Invented Writing — 4 credits`)

  const off = last(await s.as(1).click("disconnect:mysdu:wp"))
  assert.ok(text(off).includes("MySDU — Not connected") && text(off).includes("Moodle — Connected"))
  assert.equal(s.mock.tokens.size, 0) // Revoked at the provider.
  assert.equal(s.count("sdu_connections") + s.count("sdu_revocations"), 0)
  assert.equal(await shown("transcript"), t.reconnect)
})

test("tokens and personal data are not readable in D1 or in logs", async ctx => {
  const s = await start(ctx)
  const dump = () => JSON.stringify(["sdu_connections", "sdu_attempts", "sdu_revocations", "accounts"].map(n => s.bot.sql.prepare("SELECT * FROM " + n).all()))
  const secret = /mock-token|Aru|TEST-001|example\.invalid|Algebra/
  const code = await s.authorize(1, "aru")
  assert.doesNotMatch(dump(), secret)
  assert.ok(!dump().includes(code.slice(-43)))
  await s.as(1).click("sdu:yes:" + code.slice(-43))
  await s.as(1).click("sdu:transcript:wp")
  s.mock.fail["/oauth/revoke"] = 503
  await s.as(1).click("disconnect:mysdu:wp")
  assert.equal(s.count("sdu_revocations"), 1)
  assert.doesNotMatch(dump(), secret)
  assert.deepEqual([...new Set(s.logged)], ["SDU Platform token was not revoked"])
})

test("declined consent", async ctx => {
  const s = await start(ctx)
  const response = await s.visit(s.mock.decide(new URL(await s.link(1)).search, ""))
  assert.equal(response.status, 400)
  assert.equal(await response.text(), t.declined)
  assert.ok(!s.mock.requests.includes("POST /oauth/token"))
  assert.equal(s.count("sdu_connections"), 0)
})

test("expired, reused, unknown and replaced states", async ctx => {
  const s = await start(ctx)
  const expired = s.mock.decide(new URL(await s.link(1)).search, "aru")
  s.bot.sql.exec("UPDATE sdu_attempts SET expires_at=0")
  const replaced = s.mock.decide(new URL(await s.link(1)).search, "aru")
  const used = s.mock.decide(new URL(await s.link(1)).search, "aru")
  // Two requests at once: only one of them may use the state.
  const both = await Promise.all([s.visit(used), s.visit(used)])
  assert.deepEqual(both.map(r => r.status).sort(), [303, 400])
  for (const url of [expired, replaced, used, bot1 + "/oauth/sdu/callback", bot1 + "/oauth/sdu/callback?state=x&code=y"]) {
    const response = await s.visit(url)
    assert.equal(response.status, 400)
  }
  assert.equal(s.mock.requests.filter(r => r === "POST /oauth/token").length, 1)
  assert.equal(s.count("sdu_connections"), 0)
})

test("another Telegram user cannot confirm, and the forwarded authorization is revoked", async ctx => {
  const s = await start(ctx)
  const code = await s.authorize(1, "aru"), yes = "sdu:yes:" + code.slice(-43)
  assert.equal(text(last(await s.as(2).click(yes))), t.expired)
  assert.equal(s.mock.tokens.size, 1)
  const answer = last(await s.as(2).send(code))
  assert.equal(text(answer), t.expired)
  assert.equal(s.mock.tokens.size, 0)
  assert.equal(text(last(await s.as(1).click(yes))), t.expired)
  assert.equal(s.count("sdu_connections"), 0)
})

test("a confirmation that is too late or refused connects nothing", async ctx => {
  const s = await start(ctx)
  const late = await s.authorize(1, "aru")
  s.bot.sql.exec("UPDATE sdu_attempts SET expires_at=0")
  assert.equal(text(last(await s.as(1).send(late))), t.expired)
  assert.equal(text(last(await s.as(1).click("sdu:yes:" + late.slice(-43)))), t.expired)
  await cleanUpSdu(s.bot.db, s.sdu)
  assert.equal(s.mock.tokens.size, 0) // The abandoned token is revoked by the hourly cleanup.
  await s.as(1).send(await s.authorize(1, "aru"))
  assert.equal(text(last(await s.as(1).click("sdu:no"))), t.cancelled)
  assert.equal(s.mock.tokens.size + s.count("sdu_attempts") + s.count("sdu_connections"), 0)
})

test("missing scopes", async ctx => {
  const s = await start(ctx)
  s.mock.grantScope = "schedule:read"
  const response = await s.visit(s.mock.decide(new URL(await s.link(1)).search, "aru"))
  assert.equal(await response.text(), t.permission)
  assert.equal(s.mock.tokens.size, 0)
  s.mock.grantScope = "profile:read schedule:read"
  await s.connect(1, "aru")
  assert.equal(text(last(await s.as(1).click("sdu:transcript:wp"))), t.permission)
  assert.ok(!s.mock.requests.some(r => r.endsWith("/transcript")))
  assert.ok(text(last(await s.as(1).click("sdu:schedule:wp"))).includes("Invented Networks"))
})

test("provider downtime and unusual answers", async ctx => {
  const s = await start(ctx), metadata = "/.well-known/oauth-authorization-server", api = "/api/integrations/v1/"
  s.mock.fail[metadata] = 503
  assert.equal(text(last(await s.as(1).click("link:mysdu:wcu"))), t.unavailable)
  assert.equal(s.count("sdu_attempts"), 0)
  s.mock.fail = {}
  for (const path of ["/oauth/token", api + "profile"]) {
    s.mock.fail = { [path]: 502 }
    const response = await s.visit(s.mock.decide(new URL(await s.link(1)).search, "aru"))
    assert.equal(response.status, 502)
    assert.equal(await response.text(), t.unavailable)
  }
  s.mock.fail = {}
  // Demo data must not pass for a real student.
  s.mock.profileSource = "demo_mock"
  assert.equal((await s.visit(s.mock.decide(new URL(await s.link(1)).search, "aru"))).status, 502)
  s.mock.profileSource = "live_sdu"
  assert.equal(s.mock.tokens.size + s.count("sdu_connections"), 0)

  await s.connect(1, "aru")
  for (const [status, message] of [[502, t.dataUnavailable], [504, t.dataUnavailable], [403, t.permission], [409, t.signIn], [429, t.wait]]) {
    s.mock.fail = { [api + "schedule"]: status }
    assert.equal(text(last(await s.as(1).click("sdu:schedule:wp"))), message)
    assert.equal(s.count("sdu_connections"), 1)
  }
  s.mock.fail = { [api + "schedule"]: 401 }
  assert.equal(text(last(await s.as(1).click("sdu:schedule:wp"))), t.reconnect)
  assert.equal(s.count("sdu_connections"), 0)

  await s.mock.close()
  assert.equal(text(last(await s.as(1).click("link:mysdu:wcu"))), t.unavailable)
})

test("disconnecting works while the provider is down, and the token is revoked later", async ctx => {
  const s = await start(ctx)
  await s.connect(1, "aru")
  s.mock.fail["/oauth/revoke"] = 503
  assert.ok(text(last(await s.as(1).click("disconnect:mysdu:wp"))).includes("MySDU — Not connected"))
  assert.equal(s.mock.tokens.size, 1)
  s.mock.fail = {}
  await cleanUpSdu(s.bot.db, s.sdu)
  assert.equal(s.mock.tokens.size + s.count("sdu_revocations"), 0)
})

test("one student never sees another student's data", async ctx => {
  const s = await start(ctx)
  await s.connect(1, "aru")
  for (const kind of ["profile", "schedule", "transcript"])
    assert.equal(text(last(await s.as(2).click(`sdu:${kind}:wp`))), t.reconnect)
  await s.connect(2, "dana")
  const seen = async id => (await Promise.all(["profile", "schedule", "transcript"].map(async k => text(last(await s.as(id).click(`sdu:${k}:wp`)))))).join("\n")
  const one = await seen(1), two = await seen(2)
  assert.ok(one.includes("TEST-001") && one.includes("TST 101") && !/TEST-002|TST 201/.test(one))
  assert.ok(two.includes("TEST-002") && two.includes("TST 201") && !/TEST-001|TST 10/.test(two))
  // Even a token copied into another user's row in D1 cannot be used there.
  s.bot.sql.exec("UPDATE sdu_connections SET token_enc=(SELECT token_enc FROM sdu_connections WHERE telegram_id=1) WHERE telegram_id=2")
  await assert.rejects(s.as(2).click("sdu:profile:wp"))
  await s.as(2).click("disconnect:mysdu:wp")
  assert.ok((await seen(1)).includes("TEST-001"))
})

test("long transcripts are split into valid messages", async ctx => {
  const s = await start(ctx), { transcript } = s.mock.students.dana
  s.mock.students.dana.transcript = Array.from({ length: 120 }, (_, i) => ({ semester: 1 + i % 8, course_code: "TST " + i, course_name: "Invented <b> course & more ".repeat(3), credits: 5 }))
  ctx.after(() => { s.mock.students.dana.transcript = transcript })
  await s.connect(1, "dana")
  const messages = (await s.as(1).click("sdu:transcript:wp")).filter(c => c[0] !== "answerCallbackQuery").slice(1)
  assert.ok(messages.length > 2)
  for (const m of messages) {
    assert.ok(text(m).length <= 4096)
    assert.equal(text(m).match(/<b>/g)?.length, text(m).match(/<\/b>/g)?.length)
  }
  assert.equal(messages.flatMap(m => text(m).match(/TST \d+/g)).length, 120)
  assert.equal(rows(last(messages)).length, 1)
})

test("linking stays off without a complete, public configuration", async () => {
  const env = { SDU_PLATFORM_ENABLED: "true", SDU_PLATFORM_URL: "https://sdu-platform.example.kz", SDU_PLATFORM_CLIENT_ID: "x", SDU_PLATFORM_TOKEN_KEY: key }
  const at = (changes, bot = "https://bot.example.workers.dev") => sduConfig({ ...env, ...changes }, bot)
  assert.equal(at({}).redirectUri, "https://bot.example.workers.dev/oauth/sdu/callback")
  for (const name of Object.keys(env)) assert.equal(at({ [name]: undefined }), undefined)
  for (const url of ["http://127.0.0.1:8790", "https://127.0.0.1", "https://localhost", "https://10.0.0.1", "https://[::1]", "http://sdu-platform.example.kz", "https://sdu-platform.example.kz/x", "nonsense"])
    assert.equal(at({ SDU_PLATFORM_URL: url }), undefined, url)
  assert.equal(at({ SDU_PLATFORM_TOKEN_KEY: "short" }), undefined)
  assert.equal(at({ SDU_PLATFORM_ENABLED: "1" }), undefined)

  const bot = setup()
  for (const lang of ["kk", "ru", "en"]) {
    await bot.click("lang:" + lang)
    const screen = last(await bot.click("link:mysdu:wcu"))
    assert.equal(text(screen), texts[lang].sdu.unavailable)
    assert.equal(rows(screen)[0][0].url, "https://my.sdu.edu.kz/")
  }
  assert.equal(texts.kk.sdu.unavailable, "SDU аккаунтын қазір байланыстыру мүмкін емес. Кейін қайталап көріңіз.")
})
