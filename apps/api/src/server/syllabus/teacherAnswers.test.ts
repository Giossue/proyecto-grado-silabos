// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import type { DraftFieldDeps, DraftSyllabus, LockedSyllabus } from "./draftField"
import { saveTeacherAnswer, teacherAnswers, UNKNOWN_QUESTION } from "./teacherAnswers"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = { message: "No tiene permiso para hacer esto." }
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const SAVED_AT = "2027-01-15T10:00:00+00:00"

const FORM = {
  secciones: [
    {
      clave: "datos",
      titulo: "Datos",
      preguntas: [
        { clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true },
        { clave: "nivel", nombre: "Nivel", tipo: "escala", obligatoria: false, ajustes: { desde: 1, hasta: 5 } },
        { clave: "temas", nombre: "Temas", tipo: "lista", obligatoria: false },
        { clave: "resumen", nombre: "Resumen", tipo: "parrafo", obligatoria: false },
      ],
    },
  ],
}

let world: FakeWorld
let facts: DraftSyllabus
let locked: LockedSyllabus | null
let form: unknown
let answers: Record<string, unknown>
let drafts: { id: string; version: number; savedAt: number; state: string }[]
let log: string[]

function deps(): DraftFieldDeps {
  return {
    bridge: fakeDeps(world),
    today: () => "2027-01-15",
    now: () => Date.parse(SAVED_AT) / 1000,
    store: {
      syllabus: async (id, userId) => (id === facts.id && userId === golden.userId ? facts : null),
      transaction: async (work) => {
        const before = structuredClone({ answers, drafts })
        try {
          return await work({
            lockSyllabus: async (id) => (log.push(`lock:${id}`), locked),
            saveDraft: async (id, version, savedAt, state) => void drafts.push({ id, version, savedAt, state }),
            keepProgress: async (id, now, person, erasing) => void log.push(`keep:${id}:${now}:${person === golden.userId}:${erasing}`),
            templateForm: async () => form,
            storedAnswers: async () => structuredClone(answers),
            saveAnswers: async () => undefined,
            saveAnswer: async (id, clave, value) => {
              log.push(`answer:${id}:${clave}`)
              if (value === undefined) delete answers[clave]
              else answers[clave] = value
            },
          })
        } catch (error) {
          answers = before.answers
          drafts = before.drafts
          throw error
        }
      },
    },
  }
}

function send(path: string, method: string, body?: string): Request {
  const headers = { "content-type": "application/json", "x-csrf-token": golden.csrfToken }
  return new Request(apiRequest(`/api/v1/teacher/syllabi/${SYLLABUS}/${path}`, { method, cookie, headers }), body === undefined ? {} : { body })
}

async function read(syllabus = SYLLABUS) {
  const response = await teacherAnswers(send("answers", "GET"), syllabus, deps())
  return { status: response.status, json: (await response.json()) as Record<string, unknown> }
}

async function put(clave: string, body: unknown, syllabus = SYLLABUS) {
  const response = await saveTeacherAnswer(send(`answers/${clave}`, "PUT", typeof body === "string" ? body : JSON.stringify(body)), syllabus, clave, deps())
  return { status: response.status, json: (await response.json()) as Record<string, unknown> }
}

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  facts = {
    id: SYLLABUS,
    state: "borrador",
    careerId: CAREER,
    convocationState: "en_curso",
    processState: "en_curso",
    dueOn: "2027-01-20",
    currentTeacher: true,
    writtenByUser: false,
    hasLibrarySubmission: false,
    subjectId: "a0000000-0000-4000-8000-000000000001",
  }
  locked = { id: SYLLABUS, state: "borrador", version: 3, subjectId: facts.subjectId }
  form = structuredClone(FORM)
  answers = { tema: "Redes" }
  drafts = []
  log = []
})

describe("GET /api/v1/teacher/syllabi/{syllabus}/answers", () => {
  it("answers with the form of the template and the answers of the syllabus", async () => {
    expect(await read()).toEqual({ status: 200, json: { formulario: FORM, respuestas: { tema: "Redes" } } })
  })

  it("lets the teacher read them after sending, but not another teacher", async () => {
    facts = { ...facts, state: "en_revision" }
    expect((await read()).status).toBe(200)
    facts = { ...facts, currentTeacher: false }
    expect(await read()).toEqual({ status: 403, json: FORBIDDEN })
  })

  it("answers 404 for a syllabus that does not exist", async () => {
    expect((await read("50000000-0000-4000-8000-000000000099")).status).toBe(404)
  })
})

describe("PUT /api/v1/teacher/syllabi/{syllabus}/answers/{clave}", () => {
  it("saves a valid answer, bumps the draft version and answers with the key and the value", async () => {
    const { status, json } = await put("nivel", { version_bloqueo: 3, valor: 4 })

    expect(status).toBe(200)
    expect(json).toEqual({ message: "Borrador guardado.", clave: "nivel", valor: 4, estado: "borrador", version_bloqueo: 4, guardado_en: SAVED_AT })
    expect(answers).toEqual({ tema: "Redes", nivel: 4 })
    expect(drafts).toEqual([{ id: SYLLABUS, version: 4, savedAt: Date.parse(SAVED_AT) / 1000, state: "borrador" }])
  })

  it("keeps the text exactly as sent", async () => {
    expect((await put("temas", '{"version_bloqueo":3,"valor":["  uno  ","dos"]}')).json.valor).toEqual(["  uno  ", "dos"])
    expect(answers.temas).toEqual(["  uno  ", "dos"])
  })

  it("rejects an answer the question does not accept with the usual validation answer, without saving", async () => {
    const { status, json } = await put("nivel", { version_bloqueo: 3, valor: 9 })

    expect(status).toBe(422)
    expect(json).toEqual({ message: "Elija en «Nivel» un número del 1 al 5", errors: { valor: ["Elija en «Nivel» un número del 1 al 5"] } })
    expect(answers).toEqual({ tema: "Redes" })
    expect(drafts).toEqual([])
  })

  it("keeps the document of a paragraph as sent", async () => {
    const valor = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Un curso", marks: [{ type: "bold" }] }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Uno" }] }] }] }] }

    expect((await put("resumen", { version_bloqueo: 3, valor })).status).toBe(200)
    expect(answers.resumen).toEqual(valor)
  })

  it.each([
    ["a kind of content the system does not know", { type: "codeBlock", content: [{ type: "text", text: "x" }] }, "El diseño contiene un elemento no permitido."],
    ["a data table", { type: "documentBlock", attrs: { kind: "unidades" } }, "El bloque no es de un tipo permitido."],
    ["a space to answer", { type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "x" } }] }, "Complete solo los espacios de respuesta. El texto, los encabezados y la estructura los define Administración."],
  ])("rejects a paragraph with %s, without saving", async (_name, node, message) => {
    const { status, json } = await put("resumen", { version_bloqueo: 3, valor: { type: "doc", content: [node] } })

    expect([status, json.errors]).toEqual([422, { valor: [message] }])
    expect(answers).toEqual({ tema: "Redes" })
    expect(drafts).toEqual([])
  })

  it.each([
    ["a text over the limit", "tema", "x".repeat(3001), "Escriba una respuesta de hasta 3000 caracteres."],
    ["two lines in a short answer", "tema", "uno\ndos", "Escriba la respuesta en una sola línea."],
  ])("rejects %s, without saving", async (_name, clave, valor, message) => {
    const { status, json } = await put(clave, { version_bloqueo: 3, valor })

    expect([status, json.errors]).toEqual([422, { valor: [message] }])
    expect(answers).toEqual({ tema: "Redes" })
  })

  it("asks for the lock version", async () => {
    const { status, json } = await put("nivel", { valor: 2 })

    expect(status).toBe(422)
    expect(Object.keys(json.errors as object)).toEqual(["version_bloqueo"])
    expect(drafts).toEqual([])
  })

  it("answers 404 with a message for a key that is not in the form, also when the form is not valid", async () => {
    expect(await put("otra", { version_bloqueo: 3, valor: "x" })).toEqual({ status: 404, json: { message: UNKNOWN_QUESTION } })
    form = { secciones: "no" }
    expect(await put("tema", { version_bloqueo: 3, valor: "x" })).toEqual({ status: 404, json: { message: UNKNOWN_QUESTION } })
    expect(UNKNOWN_QUESTION).toBe("La pregunta no existe en el formulario.")
    expect(answers).toEqual({ tema: "Redes" })
  })

  it("removes the key when the answer is empty", async () => {
    const { status, json } = await put("tema", { version_bloqueo: 3, valor: "   " })

    expect([status, json.valor]).toEqual([200, null])
    expect(answers).toEqual({})
    expect(log).toEqual([`lock:${SYLLABUS}`, `keep:${SYLLABUS}:${Date.parse(SAVED_AT) / 1000}:true:false`, `answer:${SYLLABUS}:tema`])
  })

  it("keeps the syllabus as it was before writing, and says when a long answer is being erased", async () => {
    const paragraph = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
    const long = "La asignatura estudia los fundamentos de las redes. ".repeat(8)
    const erasing = async (valor: unknown) => {
      answers = { tema: "Redes", resumen: paragraph(long) }
      log = []
      expect((await put("resumen", { version_bloqueo: 3, valor })).status).toBe(200)
      return log.filter((entry) => entry.startsWith("keep:")).map((entry) => entry.split(":").at(-1))
    }

    expect(await erasing(paragraph(`${long} Algo más.`))).toEqual(["false"])
    expect(await erasing(paragraph("a"))).toEqual(["true"])
    expect(await erasing(null)).toEqual(["true"])
    expect(await erasing(paragraph(long))).toEqual([])
  })

  it("answers a conflict when the draft changed in another session, without saving", async () => {
    const { status, json } = await put("tema", { version_bloqueo: 2, valor: "Otra" })

    expect([status, json]).toEqual([409, { message: "El borrador cambió en otra sesión. Recargue antes de continuar.", code: "conflicto_version_borrador", version_bloqueo_actual: 3 }])
    expect(answers).toEqual({ tema: "Redes" })
  })

  it("forbids another teacher, a paused process, an expired deadline and a sent syllabus", async () => {
    for (const change of [{ currentTeacher: false }, { processState: "pausado" }, { dueOn: "2027-01-10" }, { state: "en_revision" }]) {
      facts = { ...facts, ...change }
      expect(await put("tema", { version_bloqueo: 3, valor: "Otra" })).toEqual({ status: 403, json: FORBIDDEN })
      facts = { ...facts, currentTeacher: true, processState: "en_curso", dueOn: "2027-01-20", state: "borrador" }
    }
    expect(answers).toEqual({ tema: "Redes" })
  })

  it("rejects a syllabus that stopped being editable while waiting for the lock", async () => {
    locked = { ...locked!, state: "en_revision" }

    expect(await put("tema", { version_bloqueo: 3, valor: "Otra" })).toEqual({
      status: 422,
      json: { message: "El sílabo no se puede editar en su estado actual.", errors: { syllabus: ["El sílabo no se puede editar en su estado actual."] } },
    })
    expect(answers).toEqual({ tema: "Redes" })
  })

  it("forbids writing a syllabus the teacher has not opened yet", async () => {
    facts = { ...facts, state: "sin_iniciar" }

    expect(await put("tema", { version_bloqueo: 3, valor: "Otra" })).toEqual({ status: 403, json: FORBIDDEN })
    expect(log).toEqual([])
  })

  describe("a syllabus the teacher opened but has not written yet", () => {
    beforeEach(() => {
      facts = { ...facts, state: "sin_iniciar", started: true }
      locked = { ...locked!, state: "sin_iniciar", started: true }
    })

    it("turns into a draft with the first answer that changes what is stored", async () => {
      expect((await put("nivel", { version_bloqueo: 3, valor: 2 })).json.estado).toBe("borrador")
      expect(drafts.map((draft) => draft.state)).toEqual(["borrador"])
    })

    it("stays not started when the answer is the one already stored or an empty one", async () => {
      expect((await put("tema", { version_bloqueo: 3, valor: "Redes" })).json.estado).toBe("sin_iniciar")
      expect((await put("nivel", { version_bloqueo: 3, valor: null })).json.estado).toBe("sin_iniciar")
      expect(drafts.map((draft) => draft.state)).toEqual(["sin_iniciar", "sin_iniciar"])
    })
  })
})
