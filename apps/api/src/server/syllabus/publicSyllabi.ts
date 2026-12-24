import type { PrismaService } from "../../prisma/prisma.service"
import { isUuid } from "../academic/structure"
import { clientIp } from "../auth/runtime"
import { strSlug } from "../documents/slug"
import { pdfResponse } from "../configuration/templateFormRoutes"
import { sharedRateLimiter, throttle, type RateLimiter } from "../http/throttle"
import { apiJson, jsonError } from "../http/responses"
import { institutionToday } from "../shared/clock"
import { createPublicSyllabiStore } from "./publicSyllabiQueries"
import { defaultSyllabusPdfDeps, type SyllabusPdfDeps } from "./syllabusPdf"

export type PublicPeriod = { id: string; code: string; ends_on: string }
export type FacultyRow = { faculty_id: string; faculty: string; logo: boolean; career_id: string | null; career: string | null }
export type CareerRow = { career: string; faculty: string; faculty_id: string; logo: boolean }
export type CurriculumFields = { curriculum_id: string; curriculum_code: string; modality: string }
export type SubjectRow = CurriculumFields & { subject_id: string; parallel_id: string | null; subject: string; code: string; cycle: number; parallel: string | null; shift: string | null }
export type ApprovedRow = CurriculumFields & { id: string; parallel_id: string; subject: string; code: string; cycle: number; parallel: string; shift: string | null }

export type PublicCurriculum = { id: string; code: string; modality: string }
export type PublicSubject = { curriculum: string; key: string; syllabus: string | null; subject: string; code: string; cycle: number; parallel: string | null; shift: string | null }

export interface PublicSyllabiStore {
  period(today: string): Promise<PublicPeriod | null>
  faculties(): Promise<FacultyRow[]>
  published(periodId: string): Promise<{ career_id: string; total: number }[]>
  career(careerId: string): Promise<CareerRow | null>
  subjects(careerId: string): Promise<SubjectRow[]>
  approved(periodId: string, careerId: string): Promise<ApprovedRow[]>
  revision(periodId: string, syllabusId: string): Promise<PublishedRevision | null>
}

export type PublishedRevision = { id: string; subject: string; parallel: string }

export type PublicSyllabiDeps = {
  store: PublicSyllabiStore
  approvedPdf: SyllabusPdfDeps["approvedPdf"]
  limiter: RateLimiter
  today: () => string
  now: () => number
}

const LISTS = { name: "public-syllabi", maxAttempts: 600, decaySeconds: 60 }
const FILES = { name: "public-syllabi-pdf", maxAttempts: 120, decaySeconds: 60 }

const TOO_MANY = "Hay demasiadas consultas desde su red. Intente de nuevo en un minuto."
const NOT_AVAILABLE = "Este sílabo no está disponible."
const PREPARING = "El PDF del sílabo se está preparando. Inténtelo de nuevo en un momento."

export function defaultPublicSyllabiDeps(prisma: PrismaService): PublicSyllabiDeps {
  return {
    store: createPublicSyllabiStore(prisma),
    approvedPdf: defaultSyllabusPdfDeps(prisma).approvedPdf,
    limiter: sharedRateLimiter(),
    today: institutionToday,
    now: () => Math.floor(Date.now() / 1000),
  }
}

async function limited(request: Request, limit: typeof LISTS, deps: PublicSyllabiDeps, work: () => Promise<Response>): Promise<Response> {
  const gate = throttle(deps.limiter, { key: `${limit.name}:${clientIp(request) ?? ""}`, maxAttempts: limit.maxAttempts, decaySeconds: limit.decaySeconds }, deps.now)
  const refused = await gate.hit()
  if (refused === null) return gate.decorate(await work())
  const response = jsonError(429, TOO_MANY)
  response.headers.set("Retry-After", refused.headers.get("retry-after") ?? "60")
  return response
}

const shown = (period: PublicPeriod | null) => (period === null ? null : { code: period.code, ends_on: period.ends_on })

const logoUrl = (facultyId: string, logo: boolean): string | null => (logo ? `/logos/facultad/${facultyId}` : null)

export function publicCareers(request: Request, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, LISTS, deps, async () => {
    const period = await deps.store.period(deps.today())
    const published = new Map((period === null ? [] : await deps.store.published(period.id)).map((row) => [row.career_id, row.total]))
    const faculties = new Map<string, { id: string; name: string; logo: string | null; careers: { id: string; name: string; syllabi: number }[] }>()
    for (const row of await deps.store.faculties()) {
      const faculty = faculties.get(row.faculty_id) ?? { id: row.faculty_id, name: row.faculty, logo: logoUrl(row.faculty_id, row.logo), careers: [] }
      if (row.career_id !== null && row.career !== null) faculty.careers.push({ id: row.career_id, name: row.career, syllabi: published.get(row.career_id) ?? 0 })
      faculties.set(row.faculty_id, faculty)
    }
    return apiJson({ period: shown(period), faculties: [...faculties.values()] })
  })
}

const bySubject = (left: PublicSubject, right: PublicSubject): number => left.cycle - right.cycle

function subjectList(subjects: SubjectRow[], approved: ApprovedRow[]): PublicSubject[] {
  const pending = new Map(approved.map((row) => [row.parallel_id, row]))
  const listed = subjects.map((row) => {
    const done = row.parallel_id === null ? undefined : pending.get(row.parallel_id)
    if (done !== undefined) pending.delete(done.parallel_id)
    const { subject, code, cycle, parallel, shift } = done ?? row
    return { curriculum: row.curriculum_id, key: row.parallel_id ?? row.subject_id, syllabus: done?.id ?? null, subject, code, cycle, parallel, shift }
  })
  const retired = [...pending.values()].map(({ curriculum_id, id, parallel_id, subject, code, cycle, parallel, shift }) => ({ curriculum: curriculum_id, key: parallel_id, syllabus: id, subject, code, cycle, parallel, shift }))
  return [...listed, ...retired].toSorted(bySubject)
}

function curriculaOf(rows: CurriculumFields[]): PublicCurriculum[] {
  const found = new Map(rows.map((row) => [row.curriculum_id, { id: row.curriculum_id, code: row.curriculum_code, modality: row.modality }]))
  return [...found.values()].toSorted((left, right) => left.code.localeCompare(right.code, "es"))
}

export function publicCareerSyllabi(request: Request, careerId: string, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, LISTS, deps, async () => {
    const career = isUuid(careerId) ? await deps.store.career(careerId) : null
    if (career === null) return jsonError(404, "Esta carrera no está disponible.")
    const period = await deps.store.period(deps.today())
    const approved = period === null ? [] : await deps.store.approved(period.id, careerId)
    const subjects = await deps.store.subjects(careerId)
    return apiJson({
      period: shown(period),
      career: career.career,
      faculty: career.faculty,
      faculty_id: career.faculty_id,
      logo: logoUrl(career.faculty_id, career.logo),
      curricula: curriculaOf([...subjects, ...approved]),
      subjects: subjectList(subjects, approved),
    })
  })
}

export function publicSyllabusFile(request: Request, syllabusId: string, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, FILES, deps, async () => {
    const period = isUuid(syllabusId) ? await deps.store.period(deps.today()) : null
    const revision = period === null ? null : await deps.store.revision(period.id, syllabusId)
    if (revision === null) return jsonError(404, NOT_AVAILABLE)
    const stored = await deps.approvedPdf(revision.id)
    if (stored?.state === "ready") return pdfResponse(stored.pdf, `${strSlug(`silabo ${revision.subject} ${revision.parallel}`)}.pdf`)
    return stored?.state === "preparing" ? jsonError(409, PREPARING) : jsonError(404, NOT_AVAILABLE)
  })
}
