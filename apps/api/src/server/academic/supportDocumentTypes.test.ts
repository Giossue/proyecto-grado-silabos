// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeSupportStore, type FakeSupportDocuments } from "./supportDocumentTesting"
import { destroySupportDocumentType, storeSupportDocumentType, updateSupportDocumentType, type SupportDocumentTypeDeps } from "./supportDocumentTypes"

const PROJECT = "a0000000-0000-4000-8000-000000000001"
const RULES = "a0000000-0000-4000-8000-000000000003"
const CREATED = "a0000000-0000-4000-8000-0000000000aa"
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const LIST = "/api/v1/admin/support-document-types"

let world: FakeWorld
let data: FakeSupportDocuments
const removed = { delete: vi.fn(async () => undefined) }

const deps = (over: Partial<SupportDocumentTypeDeps> = {}): SupportDocumentTypeDeps => ({ bridge: fakeDeps(world), store: fakeSupportStore(data), storage: removed as never, newId: () => CREATED, ...over })

const request = (method: string, url: string, body?: unknown) =>
  new Request(`http://localhost:3000${url}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { accept: "application/json", "content-type": "application/json", referer: "http://localhost:3000/admin", cookie, "x-csrf-token": golden.csrfToken },
  })

const asRole = (role: string, careerId: string | null = null) => (world.assignments = [makeAssignment({ role, careerId })])
const read = async (response: Response) => ({ status: response.status, body: JSON.parse(await response.text()) })
const store = async (body: unknown, over = {}) => read(await storeSupportDocumentType(request("POST", LIST, body), deps(over)))
const update = async (id: string, body: unknown) => read(await updateSupportDocumentType(request("PUT", `${LIST}/${id}`, body), id, deps()))
const destroy = async (id: string) => read(await destroySupportDocumentType(request("DELETE", `${LIST}/${id}`), id, deps()))

function file(id: string, typeId: string, careerId: string | null) {
  data.objects.set(`o-${id}`, { id: `o-${id}`, disk: "private", path: `documentos-apoyo/${id}/original.pdf`, name: "a.pdf", mime: "application/pdf", size: 1, sha256: "x", classification: "documento_apoyo", ownerId: null, storedAt: NOW })
  data.documents.set(id, { id, typeId, careerId, objectId: `o-${id}`, uploadedBy: "u", uploadedAt: NOW })
}

beforeEach(() => {
  world = { sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]), users: [makeUser()], assignments: [] }
  asRole("administrador")
  data = {
    careers: ["c-1", "c-2"],
    types: new Map([
      [PROJECT, { id: PROJECT, name: "Proyecto de carrera", hint: "El vigente.", required: true, institutional: false }],
      [RULES, { id: RULES, name: "Reglamento", hint: null, required: true, institutional: true }],
    ]),
    documents: new Map(),
    objects: new Map(),
  }
  removed.delete.mockClear()
})

describe("the types of support documents", () => {
  it("adds one with its name and hint without extra spaces", async () => {
    expect(await store({ name: "  TIC,   TAC e IA ", hint: " Las  herramientas de cada materia ", required: true, institutional: false })).toEqual({
      status: 201,
      body: { message: "Documento agregado.", type: { id: CREATED, name: "TIC, TAC e IA", hint: "Las herramientas de cada materia", required: true, institutional: false } },
    })
    expect(data.types.get(CREATED)).toMatchObject({ name: "TIC, TAC e IA", hint: "Las herramientas de cada materia" })
  })

  it("asks for a hint and for a name that is not in the list, whatever its capital letters", async () => {
    const errors = async (body: unknown) => (await store(body)).body.errors
    expect(Object.keys(await errors({ name: " ", hint: " ", required: true, institutional: false }))).toEqual(["name", "hint"])
    expect(await errors({ name: "PROYECTO  de carrera", hint: "El vigente.", required: true, institutional: false })).toEqual({ name: ["Ya hay un documento con ese nombre."] })
    expect(Object.keys(await errors({ name: "x".repeat(121), hint: "y".repeat(301), required: true, institutional: false }))).toEqual(["name", "hint"])
    expect(Object.keys(await errors({ name: "Guía" }))).toEqual(["hint", "required", "institutional"])
    expect(data.types.size).toBe(2)
  })

  it("explains the repeated name when two people add it at the same time", async () => {
    const taken = Object.assign(new Error("duplicate key"), { code: "23505" })
    const over = { store: { ...fakeSupportStore(data), transaction: async () => Promise.reject(taken) } }
    expect(await store({ name: "Guía", hint: "El vigente.", required: true, institutional: false }, over)).toMatchObject({ status: 422, body: { errors: { name: ["Ya hay un documento con ese nombre."] } } })
  })

  it("changes its name, its hint and whether it is required, also with files", async () => {
    file("d-1", PROJECT, "c-1")
    expect(await update(PROJECT, { name: "Proyecto de carrera", hint: "El aprobado.", required: false, institutional: false })).toMatchObject({ status: 200, body: { message: "Documento actualizado." } })
    expect(data.types.get(PROJECT)).toEqual({ id: PROJECT, name: "Proyecto de carrera", hint: "El aprobado.", required: false, institutional: false })
  })

  it("changes who uploads it only while there are no files", async () => {
    file("d-1", PROJECT, "c-1")
    expect(await update(PROJECT, { name: "Proyecto", hint: "El vigente.", required: true, institutional: true })).toMatchObject({ status: 422, body: { errors: { institutional: ["El documento ya tiene archivos. Para cambiar el responsable, quítelo de la lista y agréguelo de nuevo."] } } })
    expect(data.types.get(PROJECT)?.name).toBe("Proyecto de carrera")
    expect((await update(RULES, { name: "Reglamento", hint: "El vigente.", required: true, institutional: false })).status).toBe(200)
    expect(data.types.get(RULES)?.institutional).toBe(false)
  })

  it("is deleted with the files of every career, and the others stay", async () => {
    file("d-1", PROJECT, "c-1")
    file("d-2", PROJECT, "c-2")
    file("d-3", RULES, null)
    expect(await destroy(PROJECT)).toEqual({ status: 200, body: { message: "Documento eliminado de la lista." } })
    expect([...data.types.keys()]).toEqual([RULES])
    expect([...data.documents.keys()]).toEqual(["d-3"])
    expect([...data.objects.keys()]).toEqual(["o-d-3"])
    expect(removed.delete.mock.calls).toEqual([["private", "documentos-apoyo/d-1/original.pdf"], ["private", "documentos-apoyo/d-2/original.pdf"]])
  })

  it("answers 404 for one that is no longer there", async () => {
    expect((await update(CREATED, { name: "Guía", hint: "El vigente.", required: true, institutional: false })).status).toBe(404)
    expect((await destroy(CREATED)).status).toBe(404)
  })

  it.each(["coordinador", "docente", "bibliotecario"])("belongs to the administrator, not to a %s", async (role) => {
    asRole(role, role === "bibliotecario" ? null : "c-1")
    expect((await store({ name: "Guía", hint: "El vigente.", required: true, institutional: false })).status).toBe(403)
    expect((await update(PROJECT, { name: "Guía", hint: "El vigente.", required: true, institutional: false })).status).toBe(403)
    expect((await destroy(PROJECT)).status).toBe(403)
    expect(data.types.size).toBe(2)
  })
})
