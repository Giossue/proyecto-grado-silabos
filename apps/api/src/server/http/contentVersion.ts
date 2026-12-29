import { createHash } from "node:crypto"
import { apiJson } from "./responses"

export const REPLACE = "reemplazar"
export const CHANGED_MEANWHILE = "cambio_simultaneo"

export const versionOf = (content: unknown): string => createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 24)

const accepted = (value: unknown): boolean => value === true || value === "1" || value === "true"

export const replaces = (input: Record<string, unknown>): boolean => accepted(input[REPLACE])

export const editedVersion = (input: Record<string, unknown>): string | null => (typeof input.version === "string" && !replaces(input) ? input.version : null)

export function changedMeanwhile(what: string, it: "lo" | "la" = "lo"): Response {
  return apiJson({ message: `${what} cambió en otra ventana o equipo mientras usted ${it} editaba. Si continúa, lo que usted escribió reemplazará esos cambios.`, code: CHANGED_MEANWHILE }, 409)
}
