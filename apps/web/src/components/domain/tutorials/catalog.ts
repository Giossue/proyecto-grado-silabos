import { CalendarPlus, CalendarRange, CircleCheck, ClipboardCheck, FileSignature, Inbox, LayoutGrid, Library, ListChecks, ListPlus, MessageSquarePlus, PencilLine, Send, Undo2, type LucideIcon } from "lucide-react"

export type TutorialId = "syllabusJourney" | "teacherSyllabus" | "coordinationCorrection" | "libraryVerification" | "adminProcess"

/** Lo que se ve de un tutorial antes de abrirlo. Va aparte del guion para no cargar GSAP en «Inicio». */
export type TutorialSummary = { id: TutorialId; title: string; description: string; seconds: number; icons: LucideIcon[] }

export const TUTORIALS: Record<TutorialId, TutorialSummary> = {
  syllabusJourney: {
    id: "syllabusJourney",
    title: "Recorrido del sílabo",
    description: "Etapas del sílabo, desde su elaboración hasta su aprobación",
    seconds: 43,
    icons: [PencilLine, ClipboardCheck, Library, FileSignature],
  },
  teacherSyllabus: {
    id: "teacherSyllabus",
    title: "Elaboración de un sílabo",
    description: "Desde la apertura del sílabo hasta su envío a revisión",
    seconds: 30,
    icons: [LayoutGrid, PencilLine, ListPlus, Send],
  },
  coordinationCorrection: {
    id: "coordinationCorrection",
    title: "Solicitud de corrección",
    description: "Cómo registrar observaciones y devolver el sílabo al docente",
    seconds: 31,
    icons: [Inbox, MessageSquarePlus, Undo2, PencilLine],
  },
  libraryVerification: {
    id: "libraryVerification",
    title: "Verificación de la bibliografía",
    description: "Revisión de los libros, solicitud de corrección y firma",
    seconds: 29,
    icons: [Inbox, Library, Undo2, FileSignature],
  },
  adminProcess: {
    id: "adminProcess",
    title: "Apertura del proceso de sílabos",
    description: "Requisitos, fechas y apertura para todas las carreras",
    seconds: 26,
    icons: [ListChecks, CalendarRange, CalendarPlus, CircleCheck],
  },
}

const OWN: Record<string, TutorialId> = {
  administrador: "adminProcess",
  coordinador: "coordinationCorrection",
  docente: "teacherSyllabus",
  bibliotecario: "libraryVerification",
}

export const tutorialsFor = (role: string | undefined): TutorialSummary[] => {
  const own = OWN[role ?? ""]
  return [TUTORIALS.syllabusJourney, ...(own ? [TUTORIALS[own]] : [])]
}

export const durationText = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
