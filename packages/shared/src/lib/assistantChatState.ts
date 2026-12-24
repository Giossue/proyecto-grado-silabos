import type { StatusTone } from "./statusTone"

export const CHAT_STATES = ["abierto", "cerrado", "proceso_cerrado", "silabo_reiniciado", "silabo_eliminado"] as const

export type ChatState = (typeof CHAT_STATES)[number]

const ENTRIES: Record<ChatState, { label: string; tone: StatusTone; note: string }> = {
  abierto: { label: "Abierto", tone: "info", note: "Es el chat actual de este sílabo" },
  cerrado: { label: "Cerrado", tone: "neutral", note: "El docente empezó un chat nuevo" },
  proceso_cerrado: { label: "Proceso cerrado", tone: "neutral", note: "El proceso de sílabos terminó" },
  silabo_reiniciado: { label: "Sílabo reiniciado", tone: "warning", note: "El sílabo se empezó de nuevo" },
  silabo_eliminado: { label: "Sílabo eliminado", tone: "danger", note: "El sílabo ya no existe" },
}

export const chatStateLabel = (state: ChatState): string => ENTRIES[state].label

export const chatStateTone = (state: ChatState): StatusTone => ENTRIES[state].tone

export const chatStateNote = (state: ChatState, reason: string | null): string => (reason ? reason.charAt(0).toUpperCase() + reason.slice(1) : ENTRIES[state].note)
