import { adminProcess } from "./admin-process"
import { coordinationCorrection } from "./coordination-correction"
import { libraryVerification } from "./library-verification"
import { syllabusJourney } from "./syllabus-journey"
import { teacherSyllabus } from "./teacher-syllabus"
import type { Tutorial } from "./types"

const OWN: Record<string, Tutorial[]> = {
  administrador: [adminProcess],
  coordinador: [coordinationCorrection],
  docente: [teacherSyllabus],
  bibliotecario: [libraryVerification],
}

export const tutorialsFor = (role: string | undefined): Tutorial[] => [syllabusJourney, ...(OWN[role ?? ""] ?? [])]
