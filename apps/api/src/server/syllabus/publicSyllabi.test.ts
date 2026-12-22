// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { createRateLimiter } from "../http/throttle"
import { publicCareerSyllabi, publicCareers, publicSyllabusFile, type PublicSyllabiDeps } from "./publicSyllabi"

const CAREER = "01a28671-34f0-7563-aac1-27c37e876d0e"
const SYLLABUS = "01a2867a-cbf9-70d3-909f-242acd4a9d74"
const period = { id: "01a28670-0000-7000-8000-000000000001", code: "ENERO-MAYO 2027", ends_on: "2027-05-30" }

const request = (ip = "203.0.113.7") => new Request("http://localhost/api/v1/public/syllabi/careers", { headers: { "x-forwarded-for": ip } })

const malla = { curriculum_id: "m1", curriculum_code: "SW-2024", modality: "presencial" }
const online = { curriculum_id: "m2", curriculum_code: "SW-2026", modality: "en_linea" }

const subjects = [
  { ...malla, subject_id: "sub-1", parallel_id: "par-a", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" },
  { ...malla, subject_id: "sub-1", parallel_id: "par-b", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "B", shift: "nocturna" },
  { ...online, subject_id: "sub-2", parallel_id: null, subject: "Redes", code: "SW-B5-001", cycle: 5, parallel: null, shift: null },
]

function deps(changes: Partial<PublicSyllabiDeps["store"]> = {}, approvedPdf: PublicSyllabiDeps["approvedPdf"] = async () => ({ state: "ready", pdf: Buffer.from("%PDF-firmado") })): PublicSyllabiDeps {
  return {
    store: {
      period: vi.fn(async () => period),
      faculties: vi.fn(async () => [
        { faculty_id: "f1", faculty: "Informática", logo: true, career_id: CAREER, career: "Software" },
        { faculty_id: "f2", faculty: "Salud", logo: false, career_id: null, career: null },
      ]),
      published: vi.fn(async () => [{ career_id: CAREER, total: 2 }]),
      career: vi.fn(async () => ({ career: "Software", faculty: "Informática", faculty_id: "f1", logo: true })),
      subjects: vi.fn(async () => subjects),
      approved: vi.fn(async () => [{ ...malla, id: SYLLABUS, parallel_id: "par-a", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" }]),
      revision: vi.fn(async () => ({ id: "revision-2", subject: "Algoritmos y Lógica de Programación", parallel: "A" })),
      ...changes,
    },
    approvedPdf,
    limiter: createRateLimiter(),
    today: () => "2026-12-21",
    now: () => 1000,
  }
}

describe("consulta pública de sílabos", () => {
  it("lista todas las facultades con sus carreras, tengan o no sílabos publicados, sin el identificador del período", async () => {
    const response = await publicCareers(request(), deps())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      period: { code: "ENERO-MAYO 2027", ends_on: "2027-05-30" },
      faculties: [
        { id: "f1", name: "Informática", logo: "/logos/facultad/f1", careers: [{ id: CAREER, name: "Software", syllabi: 2 }] },
        { id: "f2", name: "Salud", logo: null, careers: [] },
      ],
    })
  })

  it("en una carrera salen todas las materias y paralelos, y solo los aprobados llevan su sílabo", async () => {
    const body = (await (await publicCareerSyllabi(request(), CAREER, deps())).json()) as { subjects: { key: string; syllabus: string | null; parallel: string | null }[] }

    expect(body).toMatchObject({ faculty_id: "f1" })
    expect(body.subjects.map((row) => [row.key, row.parallel, row.syllabus])).toEqual([["par-a", "A", SYLLABUS], ["par-b", "B", null], ["sub-2", null, null]])
  })

  it("dice las mallas de la carrera y a cuál pertenece cada materia", async () => {
    const body = (await (await publicCareerSyllabi(request(), CAREER, deps())).json()) as { curricula: unknown; subjects: { key: string; curriculum: string }[] }

    expect(body.curricula).toEqual([{ id: "m1", code: "SW-2024", modality: "presencial" }, { id: "m2", code: "SW-2026", modality: "en_linea" }])
    expect(body.subjects.map((row) => [row.key, row.curriculum])).toEqual([["par-a", "m1"], ["par-b", "m1"], ["sub-2", "m2"]])
  })

  it("sin un período vigente con sílabos aprobados igual muestra las materias, pero ningún archivo", async () => {
    const none = deps({ period: vi.fn(async () => null) })

    const body = (await (await publicCareerSyllabi(request(), CAREER, none)).json()) as { period: unknown; subjects: { syllabus: string | null }[] }
    expect(body.period).toBeNull()
    expect(body.subjects.every((row) => row.syllabus === null)).toBe(true)
    expect((await publicSyllabusFile(request(), SYLLABUS, none)).status).toBe(404)
    expect(none.store.revision).not.toHaveBeenCalled()
  })

  it("entrega el PDF firmado de la última revisión de un sílabo aprobado", async () => {
    const approvedPdf = vi.fn(async () => ({ state: "ready" as const, pdf: Buffer.from("%PDF-firmado") }))
    const response = await publicSyllabusFile(request(), SYLLABUS, deps({}, approvedPdf))

    expect(approvedPdf).toHaveBeenCalledExactlyOnceWith("revision-2")
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(response.headers.get("content-disposition")).toBe("inline; filename=silabo-algoritmos-y-logica-de-programacion-a.pdf")
    expect(await response.text()).toBe("%PDF-firmado")
  })

  it("un sílabo que no está aprobado o es de otro período no se puede pedir por su dirección, ni se arma su PDF", async () => {
    const approvedPdf = vi.fn()
    const response = await publicSyllabusFile(request(), SYLLABUS, deps({ revision: vi.fn(async () => null) }, approvedPdf))

    expect(response.status).toBe(404)
    expect(approvedPdf).not.toHaveBeenCalled()
  })

  it("con el PDF aún preparándose avisa, y sin archivo guardado no lo entrega", async () => {
    expect((await publicSyllabusFile(request(), SYLLABUS, deps({}, async () => ({ state: "preparing" })))).status).toBe(409)
    expect((await publicSyllabusFile(request(), SYLLABUS, deps({}, async () => null))).status).toBe(404)
  })

  it("una dirección que no es un identificador no llega a la base", async () => {
    const none = deps()

    expect((await publicSyllabusFile(request(), "1 or 1=1", none)).status).toBe(404)
    expect((await publicCareerSyllabi(request(), "../usuarios", none)).status).toBe(404)
    expect(none.store.period).not.toHaveBeenCalled()
    expect(none.store.career).not.toHaveBeenCalled()
  })

  it("limita las peticiones de archivos por dirección, sin afectar a otra", async () => {
    const shared = deps()
    for (let count = 0; count < 120; count++) await publicSyllabusFile(request(), SYLLABUS, shared)

    expect((await publicSyllabusFile(request(), SYLLABUS, shared)).status).toBe(429)
    expect((await publicSyllabusFile(request("198.51.100.4"), SYLLABUS, shared)).status).toBe(200)
  })
})
