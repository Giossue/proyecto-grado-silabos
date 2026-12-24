export type TutorialId = "syllabusJourney" | "teacherSyllabus" | "coordinationCorrection" | "libraryVerification" | "adminProcess"

/** Lo que se ve de un tutorial antes de abrirlo. Va aparte del guion para no cargar GSAP en «Inicio». */
export type TutorialSummary = { id: TutorialId; title: string; question: string; description: string; seconds: number }

export const TUTORIALS: Record<TutorialId, TutorialSummary> = {
  syllabusJourney: {
    id: "syllabusJourney",
    title: "Recorrido del sílabo",
    question: "¿Qué pasos sigue un sílabo hasta su aprobación?",
    description: "Etapas del sílabo, desde su elaboración hasta su aprobación",
    seconds: 43,
  },
  teacherSyllabus: {
    id: "teacherSyllabus",
    title: "Elaboración de un sílabo",
    question: "¿Cómo se elabora y se envía un sílabo?",
    description: "Desde la apertura del sílabo hasta su envío a revisión",
    seconds: 30,
  },
  coordinationCorrection: {
    id: "coordinationCorrection",
    title: "Solicitud de corrección",
    question: "¿Cómo se solicita una corrección al docente?",
    description: "Cómo registrar observaciones y devolver el sílabo al docente",
    seconds: 31,
  },
  libraryVerification: {
    id: "libraryVerification",
    title: "Verificación de la bibliografía",
    question: "¿Cómo se verifica la bibliografía de un sílabo?",
    description: "Revisión de los libros, solicitud de corrección y firma",
    seconds: 29,
  },
  adminProcess: {
    id: "adminProcess",
    title: "Apertura del proceso de sílabos",
    question: "¿Cómo se abre el proceso de sílabos?",
    description: "Requisitos, fechas y apertura para todas las carreras",
    seconds: 26,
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
