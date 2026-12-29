// @vitest-environment node
import JSZip from "jszip"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AppSession } from "../auth/types"
import { archiveNames, OMITTED_HEADER, syllabusArchiveFor, type ArchivedSyllabus, type SyllabusArchiveDeps } from "./syllabusArchive"

const id = (last: number) => `01a1c5ba-1111-7000-8000-${String(last).padStart(12, "0")}`
const syllabus = (last: number, overrides: Partial<ArchivedSyllabus> = {}): ArchivedSyllabus => ({
  id: id(last),
  state: "aprobado",
  careerId: "software",
  convocationState: "cerrado",
  processState: "cerrado",
  dueOn: "2026-10-01",
  currentTeacher: true,
  writtenByUser: true,
  hasLibrarySubmission: true,
  subject: "Bases de Datos",
  parallel: "A",
  career: "Software",
  period: "2026-2",
  path: `silabos/${last}.pdf`,
  ...overrides,
})
const session = (role: string, careerId: string | null) => ({ user: { id: "user-1", active: true }, activeRole: { role, careerId } }) as unknown as AppSession
const teacher = session("docente", "software")

let rows: ArchivedSyllabus[]
let broken: string[]
const deps = (): SyllabusArchiveDeps => ({
  syllabi: async (ids) => rows.filter((row) => ids.includes(row.id)),
  read: async (path) => {
    if (broken.includes(path)) throw new Error("sin archivo")
    return Buffer.from(`%PDF ${path}`)
  },
})
const ask = (syllabi: unknown, who = teacher) =>
  syllabusArchiveFor(new Request("http://localhost/api/v1/exports/syllabi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ syllabi }) }), who, deps())
const contents = async (response: Response): Promise<Record<string, string>> => {
  const zip = await JSZip.loadAsync(await response.arrayBuffer(), { checkCRC32: true })
  return Object.fromEntries(await Promise.all(Object.values(zip.files).map(async (file) => [file.name, await file.async("string")] as const)))
}

describe("POST exports/syllabi", () => {
  beforeEach(() => {
    rows = [syllabus(1), syllabus(2, { subject: "Cálculo", parallel: "B" })]
    broken = []
  })

  afterEach(() => void vi.useRealTimers())

  it("gives a zip with the stored PDF of each chosen syllabus, named by subject and section", async () => {
    const response = await ask([id(1), id(2)])
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/zip")
    expect(response.headers.get(OMITTED_HEADER)).toBe("0")
    expect(await contents(response)).toEqual({ "Bases de Datos - Paralelo A.pdf": "%PDF silabos/1.pdf", "Cálculo - Paralelo B.pdf": "%PDF silabos/2.pdf" })
  })

  it("dates the files with the clock of the institution", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-30T02:15:30Z"), toFake: ["Date"] })
    const zip = await JSZip.loadAsync(await (await ask([id(1)])).arrayBuffer())
    expect(Object.values(zip.files)[0]!.date.toISOString()).toBe("2026-12-29T21:15:30.000Z")
  })

  it("leaves out and counts the ones not approved, without PDF or whose file cannot be read", async () => {
    rows = [syllabus(1), syllabus(2, { path: null }), syllabus(3, { state: "en_revision" }), syllabus(4)]
    broken = ["silabos/4.pdf"]
    const response = await ask([id(1), id(2), id(3), id(4)])
    expect(response.headers.get(OMITTED_HEADER)).toBe("3")
    expect(Object.keys(await contents(response))).toEqual(["Bases de Datos - Paralelo A.pdf"])
  })

  it("says when none has its PDF ready", async () => {
    rows = [syllabus(1, { path: null })]
    expect((await ask([id(1)])).status).toBe(409)
  })

  it("downloads nothing when one of them is out of reach or does not exist", async () => {
    rows = [syllabus(1), syllabus(2, { currentTeacher: false, writtenByUser: false })]
    expect((await ask([id(1), id(2)])).status).toBe(403)
    expect((await ask([id(1), id(9)])).status).toBe(403)
    expect((await ask([id(1)], session("docente", "otra"))).status).toBe(403)
    expect((await ask([id(1)], session("coordinador", "otra"))).status).toBe(403)
    expect((await ask([id(1)], session("administrador", null))).status).toBe(403)
  })

  it("lets the coordinator of the career and the library download too, with the same rule as viewing the syllabus", async () => {
    rows = [syllabus(1, { currentTeacher: false, writtenByUser: false })]
    for (const who of [session("coordinador", "software"), session("bibliotecario", null)]) expect((await ask([id(1)], who)).status).toBe(200)
  })

  it("rejects an empty list, repeated or invalid identifiers and more than 200", async () => {
    for (const wrong of [undefined, [], ["x"], [id(1), id(1)], Array.from({ length: 201 }, (_, index) => id(index))]) expect((await ask(wrong)).status).toBe(422)
  })
})

describe("archiveNames", () => {
  it("separates periods and careers in folders only when there are several, and never repeats a name", () => {
    expect(archiveNames([syllabus(1), syllabus(2)])).toEqual(["Bases de Datos - Paralelo A.pdf", "Bases de Datos - Paralelo A (2).pdf"])
    expect(archiveNames([syllabus(1), syllabus(2, { period: "2027-1" })])).toEqual(["2026-2/Bases de Datos - Paralelo A.pdf", "2027-1/Bases de Datos - Paralelo A.pdf"])
    expect(archiveNames([syllabus(1), syllabus(2, { career: "Derecho" })])).toEqual(["Software/Bases de Datos - Paralelo A.pdf", "Derecho/Bases de Datos - Paralelo A.pdf"])
  })

  it("cannot leave the zip or carry characters Windows rejects", () => {
    expect(archiveNames([syllabus(1, { subject: "../../etc: ¿Qué/es?" }), syllabus(2, { career: ".." })])).toEqual(["Software/.. .. etc ¿Qué es - Paralelo A.pdf", "Sin nombre/Bases de Datos - Paralelo A.pdf"])
  })
})
