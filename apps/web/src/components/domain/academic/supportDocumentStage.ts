import type { SupportDocumentStage } from "@/api/support-documents"
import type { StatusTone } from "@/components/domain/StatusBadge"

type StageDisplay = { label: string; tone: StatusTone; hint?: string; busy?: boolean }

const STAGES: Record<SupportDocumentStage, StageDisplay> = {
  en_cola: { label: "En cola", tone: "neutral", hint: "Espera su turno para prepararse. Puede cerrar esta pantalla." },
  preparando_vista: { label: "Preparando vista", tone: "info", busy: true, hint: "Se está pasando a PDF para verlo en pantalla." },
  sin_vista: { label: "Sin vista previa", tone: "warning", hint: "No se pudo pasar a PDF: los docentes solo pueden descargarlo y el asistente no lo lee. Súbalo en PDF con «Actualizar»." },
  en_cola_lectura: { label: "En cola", tone: "neutral", hint: "Los docentes ya pueden verlo. Espera su turno para que lo lea el asistente." },
  leyendo: { label: "Leyendo con IA", tone: "info", busy: true, hint: "Los docentes ya pueden verlo. El asistente lo está leyendo y puede tardar unos minutos." },
  sin_lectura: { label: "Sin lectura de IA", tone: "warning", hint: "Los docentes ya pueden verlo y el asistente lo leerá cuando le pregunten. Para intentarlo antes, suba otra vez el archivo con «Actualizar»." },
  listo: { label: "Listo", tone: "success" },
}

const UNDERWAY: readonly SupportDocumentStage[] = ["en_cola", "preparando_vista", "en_cola_lectura", "leyendo"]

export const stageDisplay = (stage: SupportDocumentStage): StageDisplay => STAGES[stage]

export const stageUnderway = (stage: SupportDocumentStage): boolean => UNDERWAY.includes(stage)
