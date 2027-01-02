import { InlineKeyboard } from "grammy"
import type { User } from "grammy/types"
import { commandNames, texts, type Command, type Lang, type Provider } from "./locales"

// Workers are stateless, so buttons carry the whole navigation path. Each letter is
// a screen: w - welcome, c - connect, p - profile, l - language, s - settings, h - help.
// For example, "wcs" is settings opened from connect, and Back leads to "wc".
export const commandPath: Record<Command, string> = {
  start: "w", connect: "wc", profile: "wp", language: "wl", help: "wh"
}

export const accounts: { id: Provider; name: string; title: string }[] = [
  { id: "mysdu", name: "MySDU", title: "🎓 MySDU" },
  { id: "moodle", name: "Moodle", title: "📚 Moodle" }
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
      for (const a of accounts) keyboard.text(a.title, "connect:" + a.id)
      keyboard.row().text(t.buttons.back, back).text(t.buttons.settings, open(path, "s"))
      break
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

export function signInScreen(lang: Lang, url: string) {
  const t = texts[lang]
  const keyboard = new InlineKeyboard().url(t.buttons.signIn, url).row().text(t.buttons.back, go("wc"))
  return { text: t.signIn, options: { parse_mode: "HTML" as const, reply_markup: keyboard } }
}
