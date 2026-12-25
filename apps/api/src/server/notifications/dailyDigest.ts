import type { QueuedMail } from "../mail/mailables"
import { wantsDailyDigest } from "../operations/emailNoticeCatalog"

export type DigestPerson = { id: string; name: string; email: string; preferences: unknown }

/** One entry per person and role with something waiting for them, and how many syllabi it is. */
export type DigestPending = { role: string; person: DigestPerson; syllabi: number }

/** Someone with notices they have not read, received since the previous summary. */
export type DigestUnread = { person: DigestPerson; roles: string[]; notices: number }

export type DigestDeps = {
  now: () => number
  timeZone: string
  settings: () => Promise<{ enabled: boolean; time: string }>
  /** `today` is the institution's date, compared with each delivery date. */
  pending: (today: string) => Promise<DigestPending[]>
  unread: (since: number) => Promise<DigestUnread[]>
  /** True only the first time a key is taken. */
  claim: (key: string) => Promise<boolean>
  release: (key: string) => Promise<void>
  /** A day is marked only after everyone got theirs, so a run cut short is retried. */
  finished: (key: string) => Promise<boolean>
  finish: (key: string) => Promise<void>
  /** When the previous summary went out; null if it is not known. */
  previous: () => Promise<number | null>
  remember: (at: number) => Promise<void>
  mail: (mail: QueuedMail) => Promise<unknown>
  frontendUrl: string
}

/** A worker that was down at the chosen hour still sends this long after it, never later in the day. */
const CATCH_UP_MINUTES = 240

function localMoment(seconds: number, timeZone: string): { date: string; weekend: boolean; monday: boolean; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(seconds * 1000))
      .map((part) => [part.type, part.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, weekend: parts.weekday === "Sat" || parts.weekday === "Sun", monday: parts.weekday === "Mon", minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

const DAY = 86_400

const summaryLines = (notices: number, syllabi: number): string[] => [
  ...(notices > 0 ? [notices === 1 ? "Tiene 1 notificación nueva sin leer." : `Tiene ${notices} notificaciones nuevas sin leer.`] : []),
  ...(syllabi > 0 ? [syllabi === 1 ? "Tiene 1 sílabo pendiente." : `Tiene ${syllabi} sílabos pendientes.`] : []),
]

/** Monday to Friday at the chosen hour: one email per person with unread notices since the previous summary or with pending work. Safe to call every minute. */
export async function runDailyDigest(deps: DigestDeps): Promise<number> {
  const { enabled, time } = await deps.settings()
  const now = deps.now()
  const moment = localMoment(now, deps.timeZone)
  const [hour, minute] = time.split(":").map(Number)
  const late = moment.minutes - (hour * 60 + minute)
  if (!enabled || moment.weekend || late < 0 || late >= CATCH_UP_MINUTES) return 0
  const day = `resumen:${moment.date}`
  if (await deps.finished(day)) return 0
  const entries = new Map<string, { person: DigestPerson; roles: string[]; notices: number; syllabi: number }>()
  const entryOf = (person: DigestPerson) => {
    const entry = entries.get(person.id) ?? { person, roles: [], notices: 0, syllabi: 0 }
    entries.set(person.id, entry)
    return entry
  }
  for (const { role, person, syllabi } of await deps.pending(moment.date)) {
    const entry = entryOf(person)
    entry.roles.push(role)
    entry.syllabi += syllabi
  }
  const since = (await deps.previous()) ?? now - late * 60 - (moment.monday ? 3 : 1) * DAY
  for (const { person, roles, notices } of await deps.unread(since)) {
    const entry = entryOf(person)
    entry.roles.push(...roles)
    entry.notices += notices
  }
  const people = [...entries.values()].filter(({ person, roles }) => wantsDailyDigest(person.preferences, roles))
  let sent = 0
  for (const { person, notices, syllabi } of people) {
    // Claimed per person: a retry, or a second worker, never repeats someone's email.
    const key = `${day}:${person.id}`
    if (!(await deps.claim(key))) continue
    try {
      await deps.mail({
        mailable: "daily",
        to: person.email,
        data: { name: person.name, lines: summaryLines(notices, syllabi), buttonLabel: "Abrir el sistema", url: `${deps.frontendUrl.replace(/(?<!\/)\/+$/, "")}/` },
      })
    } catch (error) {
      await deps.release(key)
      throw error
    }
    sent += 1
  }
  await deps.remember(now)
  await deps.finish(day)
  return sent
}
