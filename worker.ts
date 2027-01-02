import { Api, GrammyError, InlineKeyboard } from "grammy"
import type { Update } from "grammy/types"
import { deleteCalendar, importCalendar, readCalendar } from "./calendar"
import { connectedAccounts as linkedAccounts, disconnect, finishConnect, forgetCode, moodleConfig, moodlePage, startMoodle, type Moodle, type MoodleEnv } from "./connect"
import { commandNames, texts, type Command, type Lang, type Provider } from "./locales"
import { accounts, commandPath, deadlineScreens, linkScreen, messageScreen, render, sduConfirmScreen, sduConsentScreen, sduDataScreens } from "./screens"
import { cancelSdu, cleanUpSdu, confirmSdu, disconnectSdu, readSdu, sduConfig, sduConnected, sduIdentity, sduPage, startSdu, type Sdu, type SduData, type SduEnv } from "./sdu"

type Env = MoodleEnv & SduEnv & { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string }

async function connectedAccounts(db: D1Database, id: number): Promise<Provider[]> {
  const [linked, sdu] = await Promise.all([linkedAccounts(db,id), sduConnected(db,id)])
  return sdu ? [...linked, "mysdu"] : linked
}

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

export async function handle(update: Update, db: D1Database, api: Api, moodle?: Moodle, sdu?: Sdu) {
  const cb = update.callback_query
  const msg = cb ? cb.message : update.message
  const user = cb?.from ?? update.message?.from
  const isPrivate = user && msg?.chat.type === "private" && msg.chat.id === user.id
  if (cb) await api.answerCallbackQuery(cb.id).catch(() => {})
  if (!isPrivate) return

  const command = update.message?.text?.match(/^\/(start|connect|profile|language|help)(?:@sdu_kenes_bot)?(?:\s|$)/i)?.[1]?.toLowerCase() as Command | undefined
  // "lang:ru" comes from the welcome screen, "lang:ru:wcsl" from the language screen.
  const [, newLang, langPath = "w"] = cb?.data?.match(/^lang:(kk|ru|en)(?::(w[cplshumd]{0,8}))?$/) ?? []
  // "connect:mysdu" and "connect:moodle" come from messages sent by earlier versions.
  const goPath = cb?.data?.match(/^go:(w[cplshumd]{0,8})$/)?.[1]
    ?? { "connect:mysdu": "wcu", "connect:moodle": "wcm" }[cb?.data ?? ""]
  const [, linkProvider, linkPath] = cb?.data?.match(/^link:(mysdu|moodle):(w[cplshumd]{0,8})$/) ?? []
  const [, offProvider, offPath] = cb?.data?.match(/^disconnect:(mysdu|moodle):(w[cplshumd]{0,8})$/) ?? []
  // The one-time code from the page that Moodle returns to after sign-in.
  const connectCode = update.message?.text?.match(/^\/start c_([\w-]{43})$/)?.[1]
  const [, sduKind, sduPath] = cb?.data?.match(/^sdu:(profile|schedule|transcript):(w[cplshumd]{0,8})$/) ?? []
  // The same kind of code, for SDU Platform. It only opens a question; "sdu:yes" connects.
  const sduCode = update.message?.text?.match(/^\/start s_([\w-]{43})$/)?.[1]
  const [, sduAnswer, sduAnswerCode] = cb?.data?.match(/^sdu:(yes(?=:)|no$)(?::([\w-]{43}))?$/) ?? []
  const calendarPath = cb?.data?.match(/^calendar:delete:(w[cplshumd]{0,8})$/)?.[1]
  const document = update.message?.document
  // Moodle's "Get calendar URL" link works without a password, so it must not stay in the chat.
  const privateLink = /\/calendar\/export_execute\.php|[?&]authtoken=/i.test(update.message?.text ?? "")
  if (cb ? !newLang && !goPath && !linkProvider && !offProvider && !sduKind && !sduAnswer && !calendarPath
    : !command && !document && !privateLink) return

  await db.prepare("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')))").run()

  if (!cb) {
    const { lang, created } = await getUser(db,user.id)
    const deadlinesPath = "wcmd"
    if (privateLink) {
      const t = texts[lang].calendar
      const deleted = await api.deleteMessage(user.id,msg.message_id).catch(() => false)
      const { text, options } = messageScreen(deadlinesPath,lang,deleted ? t.privateLink : t.privateLinkDelete)
      await api.sendMessage(user.id,text,options)
      return
    }
    if (document) {
      const result = await importCalendar(db,user.id,api,document)
      const screens = deadlineScreens(deadlinesPath,lang,await readCalendar(db,user.id),texts[lang].calendar.results[result])
      for (const { text, options } of screens) await api.sendMessage(user.id,text,options)
      return
    }
    if (sduCode) {
      const account = sdu && await sduIdentity(db,user.id,sduCode,sdu)
      const { text, options } = account ? sduConfirmScreen(lang,sduCode,account) : messageScreen("wcu",lang,texts[lang].sdu.expired)
      await api.sendMessage(user.id,text,options)
      return
    }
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

  if (linkProvider) {
    const id = linkProvider as Provider
    const { lang } = await getUser(db,user.id)
    const connected = await connectedAccounts(db,user.id)
    if (id === "mysdu" && sdu && !connected.includes(id)) {
      const url = await startSdu(db,user.id,sdu)
      await edit(api,user.id,msg.message_id,url
        ? sduConsentScreen(linkPath,lang,url)
        : messageScreen(linkPath,lang,texts[lang].sdu.unavailable))
      return
    }
    const url = id === "moodle" && moodle && !connected.includes(id) ? await startMoodle(db,user.id,moodle) : undefined
    await edit(api,user.id,msg.message_id,connected.includes(id)
      ? render(linkPath,lang,user,connected)
      : linkScreen(linkPath,lang,id,url))
    return
  }

  if (sduAnswer) {
    const { lang } = await getUser(db,user.id)
    const t = texts[lang].sdu
    let text = t.cancelled
    if (sduAnswer === "no") await cancelSdu(db,user.id,sdu)
    // A repeated click or a retried update finds the account already connected.
    else text = sdu && (await confirmSdu(db,user.id,sduAnswerCode,sdu) || await sduConnected(db,user.id)) ? t.done : t.expired
    await edit(api,user.id,msg.message_id,messageScreen("wcu",lang,text))
    return
  }

  if (sduKind) {
    const { lang } = await getUser(db,user.id)
    const t = texts[lang].sdu
    if (sdu) await edit(api,user.id,msg.message_id,{ text: t.loading, options: { parse_mode: "HTML", reply_markup: new InlineKeyboard() } })
    const data = sdu ? await readSdu(db,user.id,sduKind as SduData,sdu) : "unavailable"
    const [first, ...rest] = typeof data === "string"
      ? [messageScreen(sduPath,lang,data === "unavailable" ? t.dataUnavailable : t[data])]
      : sduDataScreens(sduPath,lang,data)
    await edit(api,user.id,msg.message_id,first)
    for (const { text, options } of rest) await api.sendMessage(user.id,text,options)
    return
  }

  if (offProvider) {
    if (offProvider === "mysdu") await disconnectSdu(db,user.id,sdu)
    await disconnect(db,user.id,offProvider as Provider)
    const { lang } = await getUser(db,user.id)
    await edit(api,user.id,msg.message_id,render(offPath,lang,user,await connectedAccounts(db,user.id)))
    return
  }

  if (calendarPath || goPath?.endsWith("d")) {
    const { lang } = await getUser(db,user.id)
    if (calendarPath) await deleteCalendar(db,user.id)
    const [first, ...rest] = deadlineScreens(calendarPath ?? goPath!,lang,await readCalendar(db,user.id))
    await edit(api,user.id,msg.message_id,first)
    for (const { text, options } of rest) await api.sendMessage(user.id,text,options)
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

async function edit(api: Api, chatId: number, messageId: number, { text, options }: { text: string; options: { parse_mode: "HTML"; reply_markup?: InlineKeyboard } }) {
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
    const moodle = moodleConfig(env,request.url)
    const sdu = sduConfig(env,request.url)
    const url = new URL(request.url)
    if (sdu && url.pathname !== "/telegram") {
      try {
        const page = await sduPage(request,env.DB,sdu)
        if (page) return page
      } catch {
        console.error("SDU Platform sign-in page failed")
        return new Response(null,{status:503})
      }
    }
    if (moodle && url.pathname !== "/telegram") {
      try {
        return await moodlePage(request,env.DB,moodle) ?? new Response(null,{status:404})
      } catch {
        console.error("Moodle sign-in page failed")
        return new Response(null,{status:503})
      }
    }
    if (url.pathname !== "/telegram" || request.method !== "POST")
      return new Response(null,{status:404})
    if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN ||
        request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET)
      return new Response(null,{status:403})
    try {
      await handle(await request.json<Update>(),env.DB,new Api(env.BOT_TOKEN),moodle,sdu)
      return new Response("OK")
    } catch {
      console.error("Telegram update failed")
      return new Response(null,{status:503})
    }
  },

  async scheduled(_event: ScheduledController, env: Env) {
    // Only the address of the provider matters here, so any address of the bot works.
    const sdu = sduConfig(env,"https://bot.invalid/")
    if (sdu) await cleanUpSdu(env.DB,sdu)
  }
}
