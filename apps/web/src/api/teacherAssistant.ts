import { api } from "@/api/client"

/** A web page an answer cites with «[n]». */
export type TeacherAssistantSource = { n: number; title: string; url: string; site: string; summary: string }

export type AssistantStep = { tool: string; ok: boolean; detail: string[] }

export type TeacherAssistantMessage = {
  id: string
  role: "usuario" | "asistente"
  status: "pendiente" | "en_ejecucion" | "completado" | "fallido"
  content: string
  error: string | null
  created_at: string
  sources: TeacherAssistantSource[]
  steps?: AssistantStep[]
}

export type TeacherAssistantChat =
  | { available: false }
  | { available: true; busy: boolean; messages: TeacherAssistantMessage[] }

const base = (syllabusId: string): string => `/teacher/syllabi/${syllabusId}/assistant`

const post = <T>(path: string, body: Record<string, unknown>) => api<T>(path, { method: "POST", body: JSON.stringify(body) })

export const getTeacherAssistant = (syllabusId: string) => api<TeacherAssistantChat>(base(syllabusId))

export const sendTeacherAssistantMessage = (syllabusId: string, message: string, idempotencyKey: string) =>
  post<{ message: string; assistant_message_id: string }>(`${base(syllabusId)}/messages`, { message, idempotency_key: idempotencyKey })

export const startNewTeacherAssistantChat = (syllabusId: string) => api<{ message: string }>(base(syllabusId), { method: "DELETE" })
