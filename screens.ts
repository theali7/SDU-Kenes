import { InlineKeyboard } from "grammy"
import type { User } from "grammy/types"
import type { Calendar } from "./calendar"
import type { SduData, SduResult } from "./sdu"
import { commandNames, texts, type Command, type Lang, type Provider } from "./locales"

// Workers are stateless, so buttons carry the whole navigation path. Each letter is
// a screen: w - welcome, c - connect, u - MySDU, m - Moodle, p - profile, l - language,
// s - settings, h - help, d - Moodle deadlines.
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

const sduData: SduData[] = ["profile", "schedule", "transcript"]
function sduRow(keyboard: InlineKeyboard, lang: Lang, path: string) {
  for (const kind of sduData) keyboard.text(texts[lang].sdu.buttons[kind], `sdu:${kind}:${path}`)
  return keyboard.row()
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
      if (a.id === "moodle") keyboard.text(t.calendar.buttons.open, open(path, "d")).row()
      if (linked && a.id === "mysdu") sduRow(keyboard, lang, path)
      if (linked) keyboard.text(t.buttons.disconnect.replace("{account}", a.name), `disconnect:${a.id}:${path}`)
      else keyboard.text(a.id === "mysdu" ? t.sdu.connect : t.buttons.linkAccount, `link:${a.id}:${path}`)
      keyboard.row().text(t.buttons.back, back)
      break
    }
    case "p": {
      const name = escapeHtml([user.first_name, user.last_name].filter(Boolean).join(" "))
      text = t.profile.replace("{language}", t.label).replace("{name}", () => name)
        + "\n\n" + statuses.join("\n")
      if (connected.includes("mysdu")) sduRow(keyboard, lang, path)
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

const html = (text: string, keyboard: InlineKeyboard) =>
  ({ text, options: { parse_mode: "HTML" as const, reply_markup: keyboard } })

// Names the provider and the shared data before the student opens it.
export function sduConsentScreen(path: string, lang: Lang, url: string) {
  const t = texts[lang]
  return html(t.sdu.consent.replace("{provider}", new URL(url).host),
    new InlineKeyboard().url(t.sdu.openProvider, url).row().text(t.buttons.back, go(path)))
}

export function sduConfirmScreen(lang: Lang, code: string, account: { id: string; name: string }) {
  const t = texts[lang].sdu
  return html(t.confirm.replace("{name}", () => escapeHtml(account.name)).replace("{id}", () => escapeHtml(account.id)),
    new InlineKeyboard().text(t.yes, "sdu:yes:" + code).text(t.no, "sdu:no"))
}

export function messageScreen(path: string, lang: Lang, text: string) {
  return html(text, new InlineKeyboard().text(texts[lang].buttons.back, go(path)))
}

// Missing values are left out; nothing is calculated or guessed.
const value = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? escapeHtml(String(v).trim().slice(0, 200)) : ""
const join = (separator: string, ...values: unknown[]) => values.filter(Boolean).join(separator)

const dayNames = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
const noDay = 7
function dayIndex(row: Record<string, unknown>) {
  // The two public clients of this API disagree on the field name, so both are read.
  const day = String(row.day_of_week ?? row.weekday ?? "").trim().toLowerCase()
  const index = /^[1-7]$/.test(day) ? Number(day) - 1 : dayNames.indexOf(day.slice(0, 3))
  return index < 0 ? noDay : index
}
const time = (v: unknown) => String(v ?? "").match(/\d{1,2}:\d{2}/)?.[0].padStart(5, "0") ?? ""

function grouped<T>(items: T[], key: (item: T) => number, title: (key: number) => string, line: (item: T) => string) {
  const groups = new Map<number, string[]>()
  for (const item of items) groups.set(key(item), [...groups.get(key(item)) ?? [], line(item)])
  return [...groups].sort(([a], [b]) => a - b).flatMap(([k, lines]) => ["", `<b>${title(k)}</b>`, ...lines])
}

// Returns one or more messages, because Telegram limits a message to 4096 characters.
export function sduDataScreens(path: string, lang: Lang, data: SduResult) {
  const t = texts[lang].sdu, f = t.fields
  let title: string, lines: string[]
  if ("profile" in data) {
    title = t.buttons.profile
    lines = ["", ...([["name", data.profile.name], ["id", data.profile.id], ["email", data.profile.email]] as const)
      .filter(([, v]) => value(v)).map(([k, v]) => `${f[k]}: ${value(v)}`)]
  } else if ("schedule" in data) {
    title = t.buttons.schedule
    const rows = [...data.schedule].sort((a, b) => time(a.start_time).localeCompare(time(b.start_time)))
    lines = grouped(rows, dayIndex, d => d === noDay ? f.otherDay : t.days[d], r => join(" ",
      join("–", time(r.start_time), time(r.end_time)),
      join(", ", join(" ", value(r.course_code), value(r.course_name)), value(r.lesson_type),
        r.is_online === true ? f.online : value(r.room) && `${f.room}: ${join(" ", value(r.building), value(r.room))}`, value(r.teacher))))
  } else {
    title = t.buttons.transcript
    const semester = (r: Record<string, unknown>) => Number(r.semester) > 0 ? Number(r.semester) : Infinity
    lines = grouped(data.transcript, semester, n => n === Infinity ? f.other : f.semester.replace("{n}", String(n)), r => join(" — ",
      join(" ", value(r.course_code), value(r.course_name)),
      join(", ", join(" ", value(r.letter_grade), value(r.grade_percent) && `${value(r.grade_percent)}%`) || value(r.grade),
        value(r.credits) && `${value(r.credits)} ${f.credits}`)))
  }
  if (!lines.length) lines = ["", t.empty]

  return split(title, lines).map((text, i, all) => i < all.length - 1
    ? { text, options: { parse_mode: "HTML" as const } }
    : messageScreen(path, lang, text))
}

// Telegram limits a message to 4096 characters.
function split(title: string, lines: string[]) {
  const messages = [`<b>${title}</b>`]
  for (const line of lines) {
    const last = messages.length - 1
    if (messages[last].length + line.length > 3800) messages.push(line)
    else messages[last] += "\n" + line
  }
  return messages
}

// Kazakhstan has one time zone. Telegram does not tell bots where a student is.
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Almaty", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
})
// The Workers runtime has no Kazakh month names, so they come from locales.ts.
function localTime(lang: Lang, time: number) {
  const p = Object.fromEntries(clock.formatToParts(time).map(({ type, value }) => [type, value]))
  return `${Number(p.day)} ${texts[lang].calendar.months[Number(p.month) - 1]}, ${p.hour}:${p.minute}`
}

const hour = 60 * 60_000
export function deadlineScreens(path: string, lang: Lang, calendar?: Calendar, note?: string) {
  const t = texts[lang].calendar, now = Date.now()
  const keyboard = new InlineKeyboard().url(t.buttons.export, "https://moodle.sdu.edu.kz/calendar/export.php").row()
  if (calendar) keyboard.text(t.buttons.delete, "calendar:delete:" + path).row()
  keyboard.text(texts[lang].buttons.back, go(path.slice(0, -1)))

  const lines = note ? ["", note] : []
  if (calendar) {
    const upcoming = calendar.deadlines.filter(d => d.due >= now)
    for (const d of upcoming) lines.push(`\n<b>${value(d.course)}</b>\n${value(d.title)}\n${localTime(lang, d.due)}`)
    if (!upcoming.length) lines.push("", t.none)
    lines.push("", t.importedAt.replace("{time}", localTime(lang, calendar.importedAt)))
    // A file can be much older than its import, and then the import time alone would mislead.
    if (calendar.importedAt - calendar.exportedAt > hour)
      lines.push(t.exportedAt.replace("{time}", localTime(lang, calendar.exportedAt)))
    lines.push(t.refresh)
  } else lines.push("", t.howTo)

  return split(t.title, lines).map((text, i, all) => i < all.length - 1
    ? { text, options: { parse_mode: "HTML" as const } }
    : html(text, keyboard))
}
