import type { PrismaService } from "../../prisma/prisma.service"
import { isUuid } from "../academic/structure"
import { clientIp } from "../auth/runtime"
import { pdfResponse } from "../configuration/templateFormRoutes"
import { sharedRateLimiter, throttle, type RateLimiter } from "../http/throttle"
import { apiJson, jsonError } from "../http/responses"
import { institutionToday } from "../shared/clock"
import { createPublicSyllabiStore } from "./publicSyllabiQueries"
import { defaultSyllabusPdfDeps, type SyllabusPdfDeps } from "./syllabusPdf"

export type PublicPeriod = { id: string; code: string; ends_on: string }
export type PublicCareer = { id: string; name: string; faculty: string; syllabi: number }
export type PublicSyllabus = { id: string; subject: string; code: string; cycle: number; parallel: string; shift: string | null }

export interface PublicSyllabiStore {
  period(today: string): Promise<PublicPeriod | null>
  careers(periodId: string): Promise<PublicCareer[]>
  syllabi(periodId: string, careerId: string): Promise<{ career: string; syllabi: PublicSyllabus[] } | null>
  revision(periodId: string, syllabusId: string): Promise<string | null>
}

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
const PREPARING = "El PDF del sílabo se está preparando. Inténtalo de nuevo en un momento."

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

const shown = ({ code, ends_on }: PublicPeriod) => ({ code, ends_on })

export function publicCareers(request: Request, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, LISTS, deps, async () => {
    const period = await deps.store.period(deps.today())
    if (period === null) return apiJson({ period: null, careers: [] })
    return apiJson({ period: shown(period), careers: await deps.store.careers(period.id) })
  })
}

export function publicCareerSyllabi(request: Request, careerId: string, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, LISTS, deps, async () => {
    const period = isUuid(careerId) ? await deps.store.period(deps.today()) : null
    const found = period === null ? null : await deps.store.syllabi(period.id, careerId)
    if (period === null || found === null) return jsonError(404, "No hay sílabos disponibles de esta carrera.")
    return apiJson({ period: shown(period), ...found })
  })
}

export function publicSyllabusFile(request: Request, syllabusId: string, deps: PublicSyllabiDeps): Promise<Response> {
  return limited(request, FILES, deps, async () => {
    const period = isUuid(syllabusId) ? await deps.store.period(deps.today()) : null
    const revision = period === null ? null : await deps.store.revision(period.id, syllabusId)
    if (revision === null) return jsonError(404, NOT_AVAILABLE)
    const stored = await deps.approvedPdf(revision)
    if (stored?.state === "ready") return pdfResponse(stored.pdf, "silabo.pdf")
    return stored?.state === "preparing" ? jsonError(409, PREPARING) : jsonError(404, NOT_AVAILABLE)
  })
}
