const KEY = "silabos:ultima-actividad"
const RECORD_EVERY_MS = 5_000
const UNATTENDED_MS = 60_000
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const

export const IDLE_NOTICE = "sesion_inactiva"
export const WARNING_MS = 5 * 60_000

type Activity = { session: string; at: number }

let own: Activity | null = null
let renewing = false

const shared = (): Activity | null => {
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Activity> | null
    return typeof stored?.session === "string" && typeof stored.at === "number" ? { session: stored.session, at: stored.at } : null
  } catch {
    return null
  }
}

/** La última actividad de esta sesión en cualquier pestaña, también antes de actualizar la página; nula si acaba de ingresar. */
const lastActivity = (session: string, now: number): number | null => {
  const times = [own, shared()].flatMap((activity) => (activity?.session === session ? [activity.at] : []))
  return times.length === 0 ? null : Math.min(now, Math.max(...times))
}

export const recordActivity = (session: string, now = Date.now(), force = false): void => {
  if (!force && own?.session === session && now - own.at < RECORD_EVERY_MS) return
  own = { session, at: now }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(own))
  } catch {
    return
  }
}

/** Una ventana sin sesión propia (el visor de PDF) cuenta para la que esté abierta en este navegador. */
export const recordSharedActivity = (): void => {
  const current = shared()
  if (current !== null) recordActivity(current.session)
}

/** Otra persona ingresó después en este navegador: esta pestaña quedó de la sesión anterior. */
export const supplanted = (session: string): boolean => {
  const stored = shared()
  return stored !== null && stored.session !== session && own?.session === session && stored.at > own.at
}

/** Avisa en este navegador que la sesión terminó o cambió en otra ventana. */
export const onSessionEnd = (ended: () => void): (() => void) => {
  const watched = shared()?.session ?? null
  const changed = (event: StorageEvent): void => {
    if (event.key === KEY && watched !== null && shared()?.session !== watched) ended()
  }
  window.addEventListener("storage", changed)
  return () => window.removeEventListener("storage", changed)
}

const framesIn = (page: Document): Document[] =>
  [...page.querySelectorAll("iframe")].flatMap((frame) => {
    try {
      return frame.contentDocument ? [frame.contentDocument, ...framesIn(frame.contentDocument)] : []
    } catch {
      return []
    }
  })

/**
 * Escucha el teclado, el ratón y la pantalla, también dentro de los marcos propios (el editor de Word y el visor de PDF),
 * que no se lo cuentan a la página. `scan` busca los marcos nuevos.
 */
export const watchActivity = (onActivity: () => void): { scan: () => void; stop: () => void } => {
  const watched = new Set<Document>()
  const listen = (target: Document): void => {
    if (watched.has(target)) return
    watched.add(target)
    for (const event of EVENTS) target.addEventListener(event, onActivity, { passive: true, capture: true })
  }
  const scan = (): void => {
    const present = new Set([document, ...framesIn(document)])
    for (const page of watched) if (!present.has(page)) watched.delete(page)
    present.forEach(listen)
  }
  scan()
  return {
    scan,
    stop: () => {
      for (const page of watched) for (const event of EVENTS) page.removeEventListener(event, onActivity, { capture: true })
      watched.clear()
    },
  }
}

export const forgetActivity = (): void => {
  own = null
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    return
  }
}

export const remainingMs = (session: string, sessionMinutes: number, now = Date.now()): number => {
  const last = lastActivity(session, now)
  return last === null ? sessionMinutes * 60_000 : Math.max(0, last + sessionMinutes * 60_000 - now)
}

/** Nadie usa el sistema desde hace un minuto: lo que la pantalla pide sola no alarga la sesión en el servidor. */
export const unattended = (now = Date.now()): boolean => {
  if (renewing || typeof window === "undefined") return false
  const last = Math.max(own?.at ?? 0, shared()?.at ?? 0)
  return last > 0 && now - last > UNATTENDED_MS
}

export const renewSession = async <T,>(renew: () => Promise<T>): Promise<T> => {
  renewing = true
  try {
    return await renew()
  } finally {
    renewing = false
  }
}

/** Con una sesión muy corta el aviso ocupa como mucho la mitad. */
export const warningMs = (sessionMinutes: number): number => Math.min(WARNING_MS, sessionMinutes * 30_000)

export const countdown = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
