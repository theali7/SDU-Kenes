import { Api, GrammyError, InlineKeyboard } from "grammy"
import type { Update } from "grammy/types"

type Env = { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string }
const labels = { kk: "🇰🇿 Қазақша", ru: "🇷🇺 Русский", en: "🇬🇧 English" }
type Lang = keyof typeof labels
const greetings = {
  kk: `Сәлем, {name}! 👋

Мен — <b>SDU Kenes</b>, сенің университеттегі жеке көмекшіңмін.

Менің мақсатым — оқу барысындағы күнделікті жұмыстарыңды жеңілдетіп, уақытыңды үнемдеуге көмектесу.

Қалай көмектесе аламын?`,
  ru: `Привет, {name}! 👋

Я — <b>SDU Kenes</b>, твой личный помощник в университете.

Моя цель — облегчить твои повседневные учебные задачи и помочь тебе сэкономить время.

Чем могу помочь?`,
  en: `Hi, {name}! 👋

I'm <b>SDU Kenes</b>, your personal university assistant.

My goal is to make your daily academic tasks easier and help you save time.

How can I help you?`
}
export function welcome(lang: Lang, name: string) {
  const safe = name.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  const keyboard = new InlineKeyboard()
  for (const [key,label] of Object.entries(labels))
    keyboard.text((key === lang ? "✅ " : "") + label, "lang:" + key)
  return { text: greetings[lang].replace("{name}", () => safe),
    options: { parse_mode: "HTML" as const, reply_markup: keyboard } }
}

export async function handle(update: Update, db: D1Database, api: Api) {
  const cb = update.callback_query
  const msg = cb ? cb.message : update.message
  const user = cb?.from ?? update.message?.from
  const lang = cb?.data?.match(/^lang:(kk|ru|en)$/)?.[1] as Lang | undefined
  if (cb) await api.answerCallbackQuery(cb.id).catch(() => {})
  if (!user || msg?.chat.type !== "private" || msg.chat.id !== user.id) return
  if (cb ? !lang : !/^\/start(?:@sdu_kenes_bot)?(?:\s|$)/i.test(update.message?.text ?? "")) return

  await db.prepare("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')))").run()
  if (!lang || !cb) {
    await db.prepare("INSERT OR IGNORE INTO users VALUES (?, 'kk')").bind(user.id).run()
    const saved = await db.prepare("SELECT lang FROM users WHERE id=?").bind(user.id).first<Lang>("lang")
    const {text,options} = welcome(saved ?? "kk",user.first_name)
    await api.sendMessage(user.id,text,options)
    return
  }
  await db.prepare("INSERT INTO users VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET lang=excluded.lang WHERE lang<>excluded.lang").bind(user.id,lang).run()
  const {text,options} = welcome(lang,user.first_name)
  if ("reply_markup" in msg && msg.reply_markup?.inline_keyboard[0]?.some(b =>
    "callback_data" in b && b.callback_data === cb.data && b.text.startsWith("✅"))) return
  try {
    await api.editMessageText(user.id,msg.message_id,text,options)
  } catch (e) {
    if (!(e instanceof GrammyError && e.description.includes("message is not modified"))) throw e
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
