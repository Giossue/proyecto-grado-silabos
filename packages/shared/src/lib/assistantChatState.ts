import type { StatusTone } from "./statusTone"

export const CHAT_STATES = ["abierto", "cerrado", "proceso_cerrado", "silabo_reiniciado", "silabo_eliminado"] as const

export type ChatState = (typeof CHAT_STATES)[number]

const ENTRIES: Record<ChatState, { label: string; tone: StatusTone; note: string }> = {
  abierto: { label: "Abierto", tone: "info", note: "Chat vigente del sílabo" },
  cerrado: { label: "Cerrado", tone: "neutral", note: "El docente inició otro chat" },
  proceso_cerrado: { label: "Proceso cerrado", tone: "neutral", note: "El proceso de sílabos terminó" },
  silabo_reiniciado: { label: "Sílabo reiniciado", tone: "warning", note: "El sílabo se reinició" },
  silabo_eliminado: { label: "Sílabo eliminado", tone: "danger", note: "El sílabo se eliminó" },
}

export const chatStateLabel = (state: ChatState): string => ENTRIES[state].label

export const chatStateTone = (state: ChatState): StatusTone => ENTRIES[state].tone

export const chatStateNote = (state: ChatState, reason: string | null): string => (reason ? reason.charAt(0).toUpperCase() + reason.slice(1) : ENTRIES[state].note)
