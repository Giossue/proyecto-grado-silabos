import { createHmac } from "node:crypto"
import { phpShape, type PhpRecord } from "../configuration/phpValues"
import { phpJson } from "./php"

export const STEP_LIMIT = "limite_pasos"
export const TIME_LIMIT = "limite_tiempo"
export const TOO_MANY_ERRORS = "demasiados_errores"
export const ANSWER = "responder_docente"
export const NOT_ALLOWED = "no_permitido"
export const TEACHER_NOT_ALLOWED = "El pedido no se atendió: el asistente se desactivó o el sílabo ya no se puede editar."

export type ToolResult = { content: string; failed: boolean; terminal: string | null; message: string | null; detail: string[] }

export function userTag(userId: string, appKey: string, prefix: string): string {
  return `${prefix}-${createHmac("sha256", appKey).update(userId).digest("hex").slice(0, 32)}`
}

function encode(data: unknown): string {
  return phpJson(phpShape(data), { unicode: true, slashes: true })
}

export function toolOk(data: PhpRecord, detail: string[] = []): ToolResult {
  return { content: encode(data), failed: false, terminal: null, message: null, detail }
}

export function toolError(message: string, detail: string[] = []): ToolResult {
  return { content: encode({ error: message }), failed: true, terminal: null, message: null, detail }
}

export function toolFinish(terminal: string, message: string): ToolResult {
  return { content: encode({ ok: true }), failed: false, terminal, message, detail: [] }
}
