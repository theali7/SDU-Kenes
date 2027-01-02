import { Api, GrammyError } from "grammy"
import type { Update } from "grammy/types"
import { callbackPath, connectedAccounts, disconnect, finishConnect, forgetCode, moodleCallback, moodleConfig, startMoodle, type Moodle, type MoodleEnv } from "./connect"
import { commandNames, texts, type Command, type Lang, type Provider } from "./locales"
import { accounts, commandPath, render, signInScreen } from "./screens"

type Env = MoodleEnv & { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string }

async function getUser(db: D1Database, id: number) {
  const { meta } = await db.prepare("INSERT OR IGNORE INTO users VALUES (?, 'kk')").bind(id).run()
  const lang = await db.prepare("SELECT lang FROM users WHERE id=?").bind(id).first<Lang>("lang")
  return { lang: lang ?? "kk", created: meta.changes > 0 }
}

async function saveLang(db: D1Database, id: number, lang: Lang) {
  const { meta } = await db.prepare("INSERT INTO users VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET lang=excluded.lang WHERE lang<>excluded.lang").bind(id,lang).run()
  return meta.changes > 0
}

// The menu is secondary: a failure here must not block the reply.
async function syncMenu(api: Api, chatId: number, lang: Lang) {
  const commands = commandNames.map(command => ({ command, description: texts[lang].commands[command] }))
  try {
    await api.setMyCommands(commands, { scope: { type: "chat", chat_id: chatId } })
  } catch {
    console.error("Command menu update failed")
  }
}

export async function handle(update: Update, db: D1Database, api: Api, moodle?: Moodle) {
  const cb = update.callback_query
  const msg = cb ? cb.message : update.message
  const user = cb?.from ?? update.message?.from
  const isPrivate = user && msg?.chat.type === "private" && msg.chat.id === user.id
  // Account buttons are answered later, with a localized alert.
  const account = isPrivate ? cb?.data?.match(/^connect:(mysdu|moodle)$/)?.[1] as Provider | undefined : undefined
  if (cb && !account) await api.answerCallbackQuery(cb.id).catch(() => {})
  if (!isPrivate) return

  const command = update.message?.text?.match(/^\/(start|connect|profile|language|help)(?:@sdu_kenes_bot)?(?:\s|$)/i)?.[1]?.toLowerCase() as Command | undefined
  // "lang:ru" comes from the welcome screen, "lang:ru:wcsl" from the language screen.
  const [, newLang, langPath = "w"] = cb?.data?.match(/^lang:(kk|ru|en)(?::(w[cplsh]{0,5}))?$/) ?? []
  const goPath = cb?.data?.match(/^go:(w[cplsh]{0,5})$/)?.[1]
  const [, offProvider, offPath] = cb?.data?.match(/^disconnect:(mysdu|moodle):(w[cplsh]{0,5})$/) ?? []
  // The one-time code from the page that Moodle returns to after sign-in.
  const connectCode = update.message?.text?.match(/^\/start c_([\w-]{43})$/)?.[1]
  if (cb ? !newLang && !goPath && !account && !offProvider : !command) return

  await db.prepare("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')))").run()

  if (!cb) {
    const { lang, created } = await getUser(db,user.id)
    const finished = connectCode && await finishConnect(db,user.id,connectCode)
    const { text: screen, options } = render(connectCode ? "wc" : commandPath[command!],lang,user,await connectedAccounts(db,user.id))
    const result = finished
      ? texts[lang].connectDone.replace("{account}", accounts.find(a => a.id === finished)!.name)
      : texts[lang].connectFailed
    const text = connectCode ? result + "\n\n" + screen : screen
    await Promise.all([
      api.sendMessage(user.id,text,options),
      (created || command === "start") && syncMenu(api,user.id,lang)
    ])
    if (finished) await forgetCode(db,connectCode)
    return
  }

  if (account) {
    const { lang } = await getUser(db,user.id).catch(() => ({ lang: "kk" as Lang }))
    // MySDU has no confirmed official way to link an account yet.
    const config = account === "moodle" ? moodle : undefined
    if (!config) {
      await api.answerCallbackQuery(cb.id,{ text: texts[lang].comingSoon, show_alert: true }).catch(() => {})
      return
    }
    await api.answerCallbackQuery(cb.id).catch(() => {})
    const connected = await connectedAccounts(db,user.id)
    // An account that is already connected can be disconnected on the profile screen.
    await edit(api,user.id,msg.message_id,connected.includes(account)
      ? render("wcp",lang,user,connected)
      : signInScreen(lang,await startMoodle(db,user.id,config)))
    return
  }

  if (offProvider) {
    await disconnect(db,user.id,offProvider as Provider)
    const { lang } = await getUser(db,user.id)
    await edit(api,user.id,msg.message_id,render(offPath,lang,user,await connectedAccounts(db,user.id)))
    return
  }

  if (goPath) {
    const { lang } = await getUser(db,user.id)
    await edit(api,user.id,msg.message_id,render(goPath,lang,user,await connectedAccounts(db,user.id)))
    return
  }

  const lang = newLang as Lang
  const changed = await saveLang(db,user.id,lang)
  const alreadyShown = "reply_markup" in msg && msg.reply_markup?.inline_keyboard[0]?.some(b =>
    "callback_data" in b && b.callback_data === cb.data && b.text.startsWith("✅"))
  const connected = await connectedAccounts(db,user.id)
  await Promise.all([
    changed && syncMenu(api,user.id,lang),
    !alreadyShown && edit(api,user.id,msg.message_id,render(langPath,lang,user,connected))
  ])
}

async function edit(api: Api, chatId: number, messageId: number, { text, options }: ReturnType<typeof render>) {
  try {
    await api.editMessageText(chatId,messageId,text,options)
  } catch (e) {
    // Repeated clicks and old messages are expected; retrying them would not help.
    if (!(e instanceof GrammyError &&
      /message is not modified|message to edit not found|message can't be edited/.test(e.description))) throw e
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    const moodle = moodleConfig(env,request.url)
    if (moodle && url.pathname === callbackPath && request.method === "GET")
      return moodleCallback(url,env.DB,moodle).catch(() => {
        console.error("Moodle callback failed")
        return new Response(null,{status:503})
      })
    if (url.pathname !== "/telegram" || request.method !== "POST")
      return new Response(null,{status:404})
    if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN ||
        request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET)
      return new Response(null,{status:403})
    try {
      await handle(await request.json<Update>(),env.DB,new Api(env.BOT_TOKEN),moodle)
      return new Response("OK")
    } catch {
      console.error("Telegram update failed")
      return new Response(null,{status:503})
    }
  }
}
