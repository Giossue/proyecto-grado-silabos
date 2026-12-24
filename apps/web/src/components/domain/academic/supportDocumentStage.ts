import type { StoredSupportDocument, SupportDocumentEntry, SupportDocumentStage } from "@/api/support-documents"
import type { StatusTone } from "@/components/domain/StatusBadge"

type StageDisplay = { label: string; tone: StatusTone; hint?: string; busy?: boolean }

const POLL_MS = 4000

const STAGES: Record<SupportDocumentStage, StageDisplay> = {
  en_cola: { label: "En cola", tone: "neutral", hint: "Disponible para los docentes. En espera de procesamiento por la IA." },
  leyendo: { label: "Procesando con IA", tone: "info", busy: true, hint: "Disponible para los docentes. El procesamiento puede tardar unos minutos." },
  sin_lectura: { label: "Sin procesar por la IA", tone: "warning", hint: "Disponible para los docentes. El asistente consultará el PDF directamente." },
  listo: { label: "Listo", tone: "success" },
}

const READ_AGAIN = "Para procesarlo de nuevo, reemplace el archivo con «Actualizar»."

export const stageDisplay = ({ stage }: StoredSupportDocument, editable: boolean): StageDisplay =>
  stage === "sin_lectura" && editable ? { ...STAGES[stage], hint: `${STAGES[stage].hint} ${READ_AGAIN}` } : STAGES[stage]

export const pollWhileReading = (entries: readonly SupportDocumentEntry[] = []): number | false =>
  entries.some(({ document }) => document?.stage === "en_cola" || document?.stage === "leyendo") ? POLL_MS : false
