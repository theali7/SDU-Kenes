// Deadlines from a calendar file (.ics) that the student exports from Moodle and sends to
// the bot. The format follows calendar/export_execute.php in Moodle 4.5.
import type { Api } from "grammy"

export type Deadline = { course: string; title: string; due: number }
type CalendarFile = { deadlines: Deadline[]; exportedAt?: number }
export type Calendar = Required<CalendarFile> & { importedAt: number }
export type ImportResult = "imported" | "same" | "older" | "invalid" | "failed"

const maxFileSize = 1_000_000

// Moodle escapes names for HTML first, then for iCalendar.
const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#039": "'" }
const plain = (value = "") => value
  .replace(/\\(.)/g, (_, c: string) => /n/i.test(c) ? " " : c)
  .replace(/&(amp|lt|gt|quot|#0?39);/g, (_, name: string) => entities[name])
  .trim()

// Moodle writes every time in UTC.
function timestamp(value = "") {
  const m = value.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/)
  return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`) : NaN
}

// Returns nothing unless this is a complete Moodle export that was read in full.
export function parseCalendar(file: string): CalendarFile | undefined {
  const lines = file.replace(/^\uFEFF/, "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/).filter(Boolean)
  if (lines[0] !== "BEGIN:VCALENDAR" || lines.at(-1) !== "END:VCALENDAR"
    || !lines.some(l => l.startsWith("PRODID:") && l.includes("Moodle"))) return

  const deadlines: Deadline[] = []
  let exportedAt: number | undefined
  let event: Record<string, string> | undefined
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") event = {}
    else if (line === "END:VEVENT" && event) {
      const due = timestamp(event.DTSTART), stamp = timestamp(event.DTSTAMP)
      if (Number.isNaN(due) || Number.isNaN(stamp)) return
      exportedAt = Math.max(exportedAt ?? 0, stamp)
      const course = plain(event.CATEGORIES), name = plain(event.SUMMARY)
      // Personal events have no course, and "Quiz opens" is a start, not a deadline.
      if (course && course !== "Site events" && !/ opens$/.test(name))
        deadlines.push({ course, title: name.replace(/ (is due|closes)$/, ""), due })
      event = undefined
    } else if (event) {
      const [, name, value] = line.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/) ?? []
      if (name) event[name] = value
    }
  }
  return { deadlines: deadlines.sort((a, b) => a.due - b.due), exportedAt }
}

export async function readCalendar(db: D1Database, userId: number): Promise<Calendar | undefined> {
  const row = await db.prepare("SELECT deadlines, exported_at, imported_at FROM calendar_imports WHERE telegram_id=?")
    .bind(userId).first<{ deadlines: string; exported_at: number; imported_at: number }>()
  return row ? { deadlines: JSON.parse(row.deadlines), exportedAt: row.exported_at, importedAt: row.imported_at } : undefined
}

export async function deleteCalendar(db: D1Database, userId: number) {
  await db.prepare("DELETE FROM calendar_imports WHERE telegram_id=?").bind(userId).run()
}

// The address contains the bot token, so errors are never passed on or logged.
async function download(api: Api, fileId: string) {
  try {
    const { file_path } = await api.getFile(fileId)
    const response = await fetch(`https://api.telegram.org/file/bot${api.token}/${file_path}`)
    return response.ok ? await response.text() : undefined
  } catch {
    return undefined
  }
}

// A new export replaces everything, so moved and removed deadlines stay correct.
export async function importCalendar(db: D1Database, userId: number, api: Api, document: { file_id: string; file_size?: number }): Promise<ImportResult> {
  if ((document.file_size ?? 0) > maxFileSize) return "invalid"
  const text = await download(api, document.file_id)
  if (text === undefined) return "failed"
  const file = parseCalendar(text)
  if (!file) return "invalid"

  const now = Date.now(), { exportedAt = now } = file, deadlines = JSON.stringify(file.deadlines)
  const saved = await readCalendar(db, userId)
  if (saved && exportedAt < saved.exportedAt) return "older"
  if (saved?.exportedAt === exportedAt && JSON.stringify(saved.deadlines) === deadlines) return "same"
  await db.prepare("INSERT INTO calendar_imports VALUES (?, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET deadlines=excluded.deadlines, exported_at=excluded.exported_at, imported_at=excluded.imported_at")
    .bind(userId, deadlines, exportedAt, now).run()
  return "imported"
}
