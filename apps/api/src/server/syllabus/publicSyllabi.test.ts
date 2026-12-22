// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { createRateLimiter } from "../http/throttle"
import { publicCareerSyllabi, publicCareers, publicSyllabusFile, type PublicSyllabiDeps } from "./publicSyllabi"

const CAREER = "01a28671-34f0-7563-aac1-27c37e876d0e"
const SYLLABUS = "01a2867a-cbf9-70d3-909f-242acd4a9d74"
const period = { id: "01a28670-0000-7000-8000-000000000001", code: "ENERO-MAYO 2027", ends_on: "2027-05-30" }

const request = (ip = "203.0.113.7") => new Request("http://localhost/api/v1/public/syllabi/careers", { headers: { "x-forwarded-for": ip } })

function deps(changes: Partial<PublicSyllabiDeps["store"]> = {}, approvedPdf: PublicSyllabiDeps["approvedPdf"] = async () => ({ state: "ready", pdf: Buffer.from("%PDF-firmado") })): PublicSyllabiDeps {
  return {
    store: {
      period: vi.fn(async () => period),
      careers: vi.fn(async () => [{ id: CAREER, name: "Software", faculty: "Informática", syllabi: 2 }]),
      syllabi: vi.fn(async () => ({ career: "Software", syllabi: [{ id: SYLLABUS, subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" }] })),
      revision: vi.fn(async () => "revision-2"),
      ...changes,
    },
    approvedPdf,
    limiter: createRateLimiter(),
    today: () => "2026-12-21",
    now: () => 1000,
  }
}

describe("consulta pública de sílabos", () => {
  it("lista las carreras del período sin sesión, y sin el identificador interno del período", async () => {
    const response = await publicCareers(request(), deps())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ period: { code: "ENERO-MAYO 2027", ends_on: "2027-05-30" }, careers: [{ id: CAREER, name: "Software", faculty: "Informática", syllabi: 2 }] })
  })

  it("sin un período vigente con sílabos aprobados no muestra carreras, sílabos ni archivos", async () => {
    const none = deps({ period: vi.fn(async () => null) })

    expect(await (await publicCareers(request(), none)).json()).toEqual({ period: null, careers: [] })
    expect((await publicCareerSyllabi(request(), CAREER, none)).status).toBe(404)
    expect((await publicSyllabusFile(request(), SYLLABUS, none)).status).toBe(404)
    expect(none.store.revision).not.toHaveBeenCalled()
  })

  it("entrega el PDF firmado de la última revisión de un sílabo aprobado", async () => {
    const approvedPdf = vi.fn(async () => ({ state: "ready" as const, pdf: Buffer.from("%PDF-firmado") }))
    const response = await publicSyllabusFile(request(), SYLLABUS, deps({}, approvedPdf))

    expect(approvedPdf).toHaveBeenCalledExactlyOnceWith("revision-2")
    expect(response.headers.get("content-type")).toBe("application/pdf")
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
  })

  it("limita las peticiones de archivos por dirección, sin afectar a otra", async () => {
    const shared = deps()
    for (let count = 0; count < 120; count++) await publicSyllabusFile(request(), SYLLABUS, shared)

    expect((await publicSyllabusFile(request(), SYLLABUS, shared)).status).toBe(429)
    expect((await publicSyllabusFile(request("198.51.100.4"), SYLLABUS, shared)).status).toBe(200)
  })
})
