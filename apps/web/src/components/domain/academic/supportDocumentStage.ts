import type { StoredSupportDocument, SupportDocumentEntry, SupportDocumentStage } from "@/api/support-documents"
import type { StatusTone } from "@/components/domain/StatusBadge"

type StageDisplay = { label: string; tone: StatusTone; hint?: string; busy?: boolean }

const POLL_MS = 4000

const STAGES: Record<SupportDocumentStage, StageDisplay> = {
  en_cola: { label: "En cola", tone: "neutral", hint: "Los docentes ya pueden verlo. Espera su turno para que lo lea el asistente." },
  leyendo: { label: "Leyendo con IA", tone: "info", busy: true, hint: "Los docentes ya pueden verlo. El asistente lo está leyendo y puede tardar unos minutos." },
  sin_lectura: { label: "Sin lectura de IA", tone: "warning", hint: "Los docentes ya pueden verlo y el asistente lo leerá cuando le pregunten." },
  listo: { label: "Listo", tone: "success" },
}

const READ_AGAIN = "Para intentarlo antes, suba otra vez el archivo con «Actualizar»."

export const stageDisplay = ({ stage }: StoredSupportDocument, editable: boolean): StageDisplay =>
  stage === "sin_lectura" && editable ? { ...STAGES[stage], hint: `${STAGES[stage].hint} ${READ_AGAIN}` } : STAGES[stage]

export const pollWhileReading = (entries: readonly SupportDocumentEntry[] = []): number | false =>
  entries.some(({ document }) => document?.stage === "en_cola" || document?.stage === "leyendo") ? POLL_MS : false
