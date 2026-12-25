const SYLLABUS_RESTARTED = "silabo.reiniciado"

const SWITCH_OF: Record<string, string> = {
  "silabo.eliminado": SYLLABUS_RESTARTED,
  "silabo.regenerado": SYLLABUS_RESTARTED,
  "proceso.plantilla_rehecho": "silabo.devuelto_borrador",
}

export const DAILY_DIGEST = "resumen_diario"

const DIGEST_BY_ROLE: Record<string, string> = {
  docente: "docente.resumen_diario",
  coordinador: "coordinacion.resumen_diario",
  bibliotecario: "biblioteca.resumen_diario",
}
const DIGEST_PENDING: Record<string, string> = {
  docente: "tiene sílabos por elaborar, corregir o firmar",
  coordinador: "hay sílabos de su carrera por revisar",
  bibliotecario: "hay bibliografías por revisar",
}

const digestDescription = (roles: string[]): string =>
  `Le avisa si tiene notificaciones nuevas sin leer, o si ${Object.keys(DIGEST_PENDING)
    .filter((role) => roles.includes(role))
    .map((role) => DIGEST_PENDING[role])
    .join(", o si ")}`

const chosen = (value: unknown): boolean | null => (value === undefined || value === null ? null : value !== false)

export function wantsEmail(preferences: unknown, type: string): boolean {
  if (typeof preferences !== "object" || preferences === null) return true
  const key = SWITCH_OF[type] ?? type
  if (Array.isArray(preferences)) return true
  const value = (preferences as Record<string, unknown>)[key]
  return value === undefined || value === null || value !== false
}

export function wantsDailyDigest(preferences: unknown, roles: string[]): boolean {
  if (typeof preferences !== "object" || preferences === null || Array.isArray(preferences)) return true
  const stored = preferences as Record<string, unknown>
  const unified = chosen(stored[DAILY_DIGEST])
  if (unified !== null) return unified
  return roles.some((role) => Object.hasOwn(DIGEST_BY_ROLE, role) && chosen(stored[DIGEST_BY_ROLE[role]!]) !== false)
}

export function emailOptionsFor(roles: string[], preferences: unknown): { type: string; label: string; description: string; enabled: boolean }[] {
  return roles.some((role) => Object.hasOwn(DIGEST_BY_ROLE, role)) ? [{ type: DAILY_DIGEST, label: "Recibir el resumen diario", description: digestDescription(roles), enabled: wantsDailyDigest(preferences, roles) }] : []
}
