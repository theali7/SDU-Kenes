import { Api, GrammyError } from "grammy"
import type { Update } from "grammy/types"
import { commandNames, texts, type Command, type Lang } from "./locales"
import { commandPath, render } from "./screens"

type Env = { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string }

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

export async function handle(update: Update, db: D1Database, api: Api) {
  const cb = update.callback_query
  const msg = cb ? cb.message : update.message
  const user = cb?.from ?? update.message?.from
  const isPrivate = user && msg?.chat.type === "private" && msg.chat.id === user.id
  // Account buttons are answered later, with a localized alert.
  const isAccount = isPrivate && /^connect:(mysdu|moodle)$/.test(cb?.data ?? "")
  if (cb && !isAccount) await api.answerCallbackQuery(cb.id).catch(() => {})
  if (!isPrivate) return

  const command = update.message?.text?.match(/^\/(start|connect|profile|language|help)(?:@sdu_kenes_bot)?(?:\s|$)/i)?.[1]?.toLowerCase() as Command | undefined
  // "lang:ru" comes from the welcome screen, "lang:ru:wcsl" from the language screen.
  const [, newLang, langPath = "w"] = cb?.data?.match(/^lang:(kk|ru|en)(?::(w[cplsh]{0,5}))?$/) ?? []
  const goPath = cb?.data?.match(/^go:(w[cplsh]{0,5})$/)?.[1]
  if (cb ? !newLang && !goPath && !isAccount : !command) return

  await db.prepare("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')))").run()

  if (!cb) {
    const { lang, created } = await getUser(db,user.id)
    const { text, options } = render(commandPath[command!],lang,user)
    await Promise.all([
      api.sendMessage(user.id,text,options),
      (created || command === "start") && syncMenu(api,user.id,lang)
    ])
    return
  }

  if (isAccount) {
    const { lang } = await getUser(db,user.id).catch(() => ({ lang: "kk" as Lang }))
    await api.answerCallbackQuery(cb.id,{ text: texts[lang].comingSoon, show_alert: true }).catch(() => {})
    return
  }

  if (goPath) {
    const { lang } = await getUser(db,user.id)
    await edit(api,user.id,msg.message_id,render(goPath,lang,user))
    return
  }

  const lang = newLang as Lang
  const changed = await saveLang(db,user.id,lang)
  const alreadyShown = "reply_markup" in msg && msg.reply_markup?.inline_keyboard[0]?.some(b =>
    "callback_data" in b && b.callback_data === cb.data && b.text.startsWith("✅"))
  await Promise.all([
    changed && syncMenu(api,user.id,lang),
    !alreadyShown && edit(api,user.id,msg.message_id,render(langPath,lang,user))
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
    if (new URL(request.url).pathname !== "/telegram" || request.method !== "POST")
      return new Response(null,{status:404})
    if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN ||
        request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET)
      return new Response(null,{status:403})
    try {
      await handle(await request.json<Update>(),env.DB,new Api(env.BOT_TOKEN))
      return new Response("OK")
    } catch {
      console.error("Telegram update failed")
      return new Response(null,{status:503})
    }
  }
}
