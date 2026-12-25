const KEY = "silabos.last-activity"
const RECORD_EVERY_MS = 5_000

export const IDLE_NOTICE = "sesion_inactiva"
export const WARNING_MS = 5 * 60_000

let own = 0

const shared = (): number => {
  try {
    return Number(window.localStorage.getItem(KEY)) || 0
  } catch {
    return 0
  }
}

/** La última actividad en cualquier pestaña del sistema: trabajar en una mantiene abiertas las demás. */
const lastActivity = (now: number): number => Math.min(now, Math.max(own, shared()))

export const recordActivity = (now = Date.now(), force = false): void => {
  if (!force && now - own < RECORD_EVERY_MS) return
  own = now
  try {
    window.localStorage.setItem(KEY, String(now))
  } catch {
    return
  }
}

export const remainingMs = (sessionMinutes: number, now = Date.now()): number => Math.max(0, lastActivity(now) + sessionMinutes * 60_000 - now)

/** Con una sesión muy corta el aviso ocupa como mucho la mitad. */
export const warningMs = (sessionMinutes: number): number => Math.min(WARNING_MS, sessionMinutes * 30_000)

export const countdown = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
