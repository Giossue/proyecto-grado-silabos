export const ASSISTANT_USES = {
  chat: "Chat",
  lectura: "PDF que abre el chat",
  busqueda: "Búsquedas en internet",
  documento: "Lectura de documentos al subirlos",
} as const

export type AssistantUse = keyof typeof ASSISTANT_USES

export const assistantUseLabel = (use: string): string => (Object.hasOwn(ASSISTANT_USES, use) ? ASSISTANT_USES[use as AssistantUse] : use)
