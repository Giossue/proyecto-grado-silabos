export const ASSISTANT_USES = {
  chat: "Chat",
  lectura: "Consulta de documentos",
  busqueda: "Búsquedas en internet",
  documento: "Procesamiento de documentos",
} as const

export type AssistantUse = keyof typeof ASSISTANT_USES

export const assistantUseLabel = (use: string): string => (Object.hasOwn(ASSISTANT_USES, use) ? ASSISTANT_USES[use as AssistantUse] : use)
