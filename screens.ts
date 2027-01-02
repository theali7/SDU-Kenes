import { InlineKeyboard } from "grammy"
import type { User } from "grammy/types"
import { commandNames, texts, type Command, type Lang, type Provider } from "./locales"

// Workers are stateless, so buttons carry the whole navigation path. Each letter is
// a screen: w - welcome, c - connect, u - MySDU, m - Moodle, p - profile, l - language,
// s - settings, h - help.
// For example, "wcs" is settings opened from connect, and Back leads to "wc".
export const commandPath: Record<Command, string> = {
  start: "w", connect: "wc", profile: "wp", language: "wl", help: "wh"
}

type Account = { id: Provider; screen: string; name: string; title: string; portal: string }
export const accounts: Account[] = [
  { id: "mysdu", screen: "u", name: "MySDU", title: "🎓 MySDU", portal: "https://my.sdu.edu.kz/" },
  { id: "moodle", screen: "m", name: "Moodle", title: "📚 Moodle", portal: "https://moodle.sdu.edu.kz/" }
]

const go = (path: string) => "go:" + path

// Opening a screen that is already in the path returns to it, so paths stay short.
function open(path: string, screen: string) {
  const index = path.indexOf(screen)
  return go(index < 0 ? path + screen : path.slice(0, index + 1))
}

const escapeHtml = (value: string) =>
  value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")

function languageRow(lang: Lang, suffix = "") {
  const keyboard = new InlineKeyboard()
  for (const [key,{label}] of Object.entries(texts))
    keyboard.text((key === lang ? "✅ " : "") + label, "lang:" + key + suffix)
  return keyboard
}

export function render(path: string, lang: Lang, user: Pick<User, "first_name" | "last_name">, connected: Provider[] = []) {
  const t = texts[lang]
  const back = go(path.slice(0, -1))
  const statuses = accounts.map(a => `${a.title} — ${connected.includes(a.id) ? t.connected : t.notConnected}`)
  let text: string
  let keyboard = new InlineKeyboard()

  switch (path.at(-1)) {
    case "c":
      text = [t.connect, ...statuses].join("\n\n")
      for (const a of accounts) keyboard.text(a.title, open(path, a.screen))
      keyboard.row().text(t.buttons.back, back).text(t.buttons.settings, open(path, "s"))
      break
    case "u":
    case "m": {
      const a = accounts.find(a => a.screen === path.at(-1))!
      const linked = connected.includes(a.id)
      text = t.account.replace("{title}", `<b>${a.title}</b>`).replace("{status}", linked ? t.connected : t.notConnected)
      // A URL button is opened by Telegram itself, so the bot and the link status are not involved.
      keyboard.url(t.buttons.openPortal, a.portal).row()
      if (linked) keyboard.text(t.buttons.disconnect.replace("{account}", a.name), `disconnect:${a.id}:${path}`)
      else keyboard.text(t.buttons.linkAccount, `link:${a.id}:${path}`)
      keyboard.row().text(t.buttons.back, back)
      break
    }
    case "p": {
      const name = escapeHtml([user.first_name, user.last_name].filter(Boolean).join(" "))
      text = t.profile.replace("{language}", t.label).replace("{name}", () => name)
        + "\n\n" + statuses.join("\n")
      keyboard.text(t.buttons.connect, open(path, "c")).row()
      for (const a of accounts) if (connected.includes(a.id))
        keyboard.text(t.buttons.disconnect.replace("{account}", a.name), `disconnect:${a.id}:${path}`).row()
      keyboard.text(t.buttons.language, open(path, "l")).row()
        .text(t.buttons.back, back)
      break
    }
    case "l":
      text = t.language
      keyboard = languageRow(lang, ":" + path).row().text(t.buttons.back, back)
      break
    case "s":
      text = t.settings
      keyboard.text(t.buttons.language, open(path, "l")).row()
        .text(t.buttons.profile, open(path, "p")).row()
        .text(t.buttons.back, back)
      break
    case "h":
      text = t.help + "\n\n" + commandNames.map(c => `/${c} — ${t.commands[c]}`).join("\n")
      keyboard.text(t.buttons.back, back)
      break
    default:
      text = t.welcome.replace("{name}", () => escapeHtml(user.first_name))
      keyboard = languageRow(lang)
  }
  return { text, options: { parse_mode: "HTML" as const, reply_markup: keyboard } }
}

// Opened with "Link account". Without a sign-in URL it explains what SDU has to provide.
export function linkScreen(path: string, lang: Lang, id: Provider, url?: string) {
  const t = texts[lang]
  const keyboard = new InlineKeyboard()
  if (url) keyboard.url(t.buttons.signIn, url)
  else keyboard.url(t.buttons.openPortal, accounts.find(a => a.id === id)!.portal)
  keyboard.row().text(t.buttons.back, go(path))
  return { text: url ? t.signIn : t.linkUnavailable[id], options: { parse_mode: "HTML" as const, reply_markup: keyboard } }
}
