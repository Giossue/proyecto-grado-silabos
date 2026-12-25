// @vitest-environment node
import { templateFormSchema, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { describe, expect, it } from "vitest"
import { changesSince, impactsOf, impactSummary, NO_IMPACT, syllabusImpact, type SyllabusImpact } from "./templateImpact"

const question = (clave: string, rest: Record<string, unknown>) => ({ clave, nombre: clave, obligatoria: true, ...rest })
const TEMA = question("tema", { tipo: "corta" })
const RECURSOS = question("recursos", { tipo: "casillas", ajustes: { opciones: ["Aula", "Laboratorio"] } })
const MODALIDAD = question("modalidad", { tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } })
const NOTA = question("nota", { tipo: "corta", obligatoria: false })
const formOf = (...preguntas: unknown[]): TemplateForm => templateFormSchema.parse({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] }) as TemplateForm
const FORM = formOf(TEMA, RECURSOS, MODALIDAD, NOTA)
const COMPLETE = { tema: "Redes", recursos: ["Aula", "Laboratorio"], modalidad: "Presencial" }

const SAME = { affected: false, lost: false, lostQuestions: [], corrected: [], backToDraft: false, moved: false }

describe("qué sílabos afecta un cambio del formulario", () => {
  it("nadie, si el cambio no toca respuestas: nombre, ayuda u orden", () => {
    const renamed = formOf(MODALIDAD, { ...TEMA, nombre: "Tema central", ayuda: "Escriba el tema" }, NOTA, RECURSOS)

    for (const state of ["sin_iniciar", "borrador", "en_revision", "correccion_solicitada", "aprobado"]) {
      expect(syllabusImpact(renamed, { state, answers: COMPLETE })).toEqual({ ...SAME, answers: COMPLETE })
    }
  })

  it("un borrador pierde la respuesta de una pregunta que ya no está y sigue en borrador", () => {
    expect(syllabusImpact(formOf(RECURSOS, MODALIDAD, NOTA), { state: "borrador", answers: COMPLETE })).toEqual({
      ...SAME,
      affected: true,
      lost: true,
      answers: { recursos: ["Aula", "Laboratorio"], modalidad: "Presencial" },
    })
  })

  it("una opción quitada deja solo la parte que el formulario nuevo acepta", () => {
    const fewer = formOf(TEMA, { ...RECURSOS, ajustes: { opciones: ["Aula"] } }, MODALIDAD, NOTA)

    expect(syllabusImpact(fewer, { state: "borrador", answers: COMPLETE })).toMatchObject({ affected: true, lost: true, answers: { ...COMPLETE, recursos: ["Aula"] } })
  })

  it("en una tabla, una celda que ya no vale se quita sola y el resto de la tabla se conserva", () => {
    const cell = (id: string, attrs: Record<string, unknown>) => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], value: null, id, ...attrs } }] }] })
    const grid = (options: string[]) => ({ type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [cell("autor", { kind: "texto" }), cell("nivel", { kind: "una", required: false, options: options.map((option) => ({ const: option, title: option })) })] }] })
    const answers = { tabla: { fila: [{ autor: "Ana", nivel: "Alto" }, { autor: "Luis", nivel: "Bajo" }] } }
    const renamed = formOf(question("tabla", { tipo: "tabla", ajustes: { cuadricula: grid(["Alto", "Medio"]) } }))

    expect(syllabusImpact(renamed, { state: "borrador", answers })).toEqual({ ...SAME, affected: true, lost: true, lostQuestions: ["tabla"], answers: { tabla: { fila: [{ autor: "Ana", nivel: "Alto" }, { autor: "Luis" }] } } })
  })

  it("quitar una pregunta sin responder no afecta a nadie", () => {
    expect(syllabusImpact(formOf(TEMA, RECURSOS, MODALIDAD), { state: "aprobado", answers: COMPLETE })).toMatchObject({ affected: false, backToDraft: false })
  })

  it.each(["en_revision", "aprobado"])("uno «%s» que pierde una respuesta vuelve a borrador", (state) => {
    expect(syllabusImpact(formOf(RECURSOS, MODALIDAD, NOTA), { state, answers: COMPLETE })).toMatchObject({ affected: true, lost: true, backToDraft: true })
  })

  it("uno con corrección solicitada se ajusta y sigue en corrección", () => {
    expect(syllabusImpact(formOf(RECURSOS, MODALIDAD, NOTA), { state: "correccion_solicitada", answers: COMPLETE })).toMatchObject({ affected: true, lost: true, backToDraft: false })
  })

  it("una pregunta obligatoria nueva que se le muestra devuelve a borrador a un enviado, sin perder nada", () => {
    const asked = formOf(TEMA, RECURSOS, MODALIDAD, NOTA, question("bibliografia", { tipo: "corta" }))

    expect(syllabusImpact(asked, { state: "en_revision", answers: COMPLETE })).toEqual({ ...SAME, affected: true, backToDraft: true, answers: COMPLETE })
    expect(syllabusImpact(asked, { state: "borrador", answers: COMPLETE })).toMatchObject({ affected: false })
    expect(syllabusImpact(asked, { state: "correccion_solicitada", answers: COMPLETE })).toMatchObject({ affected: false })
  })

  it("una obligatoria nueva que su condición oculta no afecta; si se muestra y falta, sí", () => {
    const asked = formOf(TEMA, RECURSOS, MODALIDAD, NOTA, question("plataforma", { tipo: "corta", mostrar_si: { pregunta: "modalidad", opciones: ["En línea"] } }))

    expect(syllabusImpact(asked, { state: "aprobado", answers: COMPLETE })).toMatchObject({ affected: false })
    expect(syllabusImpact(asked, { state: "aprobado", answers: { ...COMPLETE, modalidad: "En línea" } })).toMatchObject({ affected: true, backToDraft: true, lost: false })
  })

  it("un enviado completo sigue igual con el mismo formulario", () => {
    expect(syllabusImpact(FORM, { state: "aprobado", answers: COMPLETE })).toMatchObject({ affected: false })
  })
})

describe("lo que se conserva cuando el formulario cambia", () => {
  const document = (...lines: string[]) => ({ type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) })
  const changed = (before: TemplateForm, now: TemplateForm, answers: Record<string, unknown>, state = "borrador") => syllabusImpact(now, { state, answers }, null, changesSince(before, now))

  const MISSPELLED = formOf(TEMA, RECURSOS, { ...MODALIDAD, ajustes: { opciones: ["Presensial", "En línea"] } }, NOTA)
  const CHOSEN = { ...COMPLETE, modalidad: "Presensial" }
  const CORRECTED = [{ clave: "modalidad", before: "Presensial", now: "Presencial" }]

  it("corregir una errata de una opción cambia la respuesta, y se dice cuál", () => {
    expect(changed(MISSPELLED, FORM, CHOSEN)).toEqual({ ...SAME, corrected: CORRECTED, moved: true, answers: COMPLETE })
    expect(changed(MISSPELLED, FORM, { ...COMPLETE, modalidad: "En línea" })).toMatchObject({ corrected: [], moved: false })
  })

  it("una opción reemplazada por otra parecida se pierde: no se elige por el docente", () => {
    const now = formOf(TEMA, RECURSOS, { ...MODALIDAD, ajustes: { opciones: ["Presencial/Virtual", "En línea"] } }, NOTA)

    expect(changed(FORM, now, COMPLETE)).toMatchObject({ affected: true, lost: true, lostQuestions: ["modalidad"], corrected: [], answers: { tema: "Redes", recursos: COMPLETE.recursos } })
  })

  it("un número que pasa a tabla cuenta como perdido", () => {
    const grid = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: null, id: "horas" } }] }] }] }] }

    expect(changed(formOf(question("horas", { tipo: "numero" })), formOf(question("horas", { tipo: "tabla", ajustes: { cuadricula: grid } })), { horas: 5 })).toMatchObject({ lost: true, lostQuestions: ["horas"] })
  })

  it("una pregunta eliminada y creada otra vez con el mismo nombre conserva la respuesta", () => {
    const now = formOf({ ...TEMA, clave: "tema_2" }, RECURSOS, MODALIDAD, NOTA)

    expect(changed(FORM, now, COMPLETE)).toEqual({ ...SAME, moved: true, answers: { tema_2: "Redes", recursos: COMPLETE.recursos, modalidad: "Presencial" } })
  })

  it("pasar de párrafo a lista, y al revés, conserva lo escrito", () => {
    const [paragraph, list] = [formOf(question("temas", { tipo: "parrafo" })), formOf(question("temas", { tipo: "lista" }))]

    expect(changed(paragraph, list, { temas: document("Redes", "Datos") })).toEqual({ ...SAME, moved: true, answers: { temas: ["Redes", "Datos"] } })
    expect(changed(list, paragraph, { temas: ["Redes", "Datos"] })).toEqual({ ...SAME, moved: true, answers: { temas: document("Redes", "Datos") } })
  })

  it("lo que ya no cabe se pierde y se dice de qué pregunta era, con el nombre que tenía", () => {
    const now = formOf(RECURSOS, { ...MODALIDAD, ajustes: { opciones: ["A distancia"] } }, NOTA)

    expect(changed(formOf({ ...TEMA, nombre: "Tema de la clase" }, RECURSOS, MODALIDAD, NOTA), now, COMPLETE)).toMatchObject({ affected: true, lost: true, lostQuestions: ["Tema de la clase", "modalidad"], answers: { recursos: COMPLETE.recursos } })
  })

  it("una respuesta que ni el formulario anterior tenía se cuenta como perdida, sin mostrar su clave", () => {
    expect(changed(FORM, FORM, { ...COMPLETE, clave_antigua: "Algo" })).toMatchObject({ lost: true, lostQuestions: [] })
  })

  it("un enviado cuyo formulario cambió vuelve a borrador con la respuesta ya corregida, sin contarla como perdida", () => {
    expect(syllabusImpact(FORM, { state: "aprobado", answers: CHOSEN, sent: { form: MISSPELLED, word: null } }, null, changesSince(MISSPELLED, FORM))).toEqual({ ...SAME, affected: true, corrected: CORRECTED, backToDraft: true, answers: COMPLETE })
  })
})

describe("las preguntas que dependen de un dato del sistema", () => {
  const PRACTICAS = question("practicas", { tipo: "corta", condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } })
  const asked = formOf(TEMA, RECURSOS, MODALIDAD, NOTA, PRACTICAS)

  it("solo faltan en el sílabo al que le tocan", () => {
    expect(syllabusImpact(asked, { state: "aprobado", answers: COMPLETE, data: { horas_practicas: "48" } })).toMatchObject({ affected: true, backToDraft: true })
    expect(syllabusImpact(asked, { state: "aprobado", answers: COMPLETE, data: { horas_practicas: "0" } })).toMatchObject({ affected: false })
  })

  it("los datos se leen solo de los enviados y aprobados, y solo si el formulario los usa", async () => {
    const read: string[] = []
    const reads = { storedAnswers: async () => COMPLETE, systemData: async (id: string) => (read.push(id), { horas_practicas: "0" }) }
    const rows = [{ id: "a", state: "aprobado" }, { id: "b", state: "borrador" }]
    const found = await impactsOf(asked, rows, reads)
    expect(found.map(({ impact }) => impact.affected)).toEqual([false, false])
    await impactsOf(FORM, rows, reads)
    expect(read).toEqual(["a"])
  })
})

describe("los enviados y aprobados comparan su envío con la plantilla actual", () => {
  const WORD = { id: "0195e7a0-0000-7000-8000-000000000901", sha256: "a".repeat(64) }
  const OLD_WORD = { id: "0195e7a0-0000-7000-8000-000000000900", sha256: "b".repeat(64) }
  const sent = (form: unknown, word: { id: string | null; sha256: string | null } | null = WORD) => ({ form, word })

  it("uno en revisión cuyo formulario cambió solo en el nombre de una pregunta vuelve a borrador, sin perder nada", () => {
    const renamed = formOf({ ...TEMA, nombre: "Tema central" }, RECURSOS, MODALIDAD, NOTA)

    expect(syllabusImpact(renamed, { state: "en_revision", answers: COMPLETE, sent: sent(FORM) }, WORD)).toEqual({ ...SAME, affected: true, backToDraft: true, answers: COMPLETE })
  })

  it("uno aprobado vuelve a borrador cuando el formulario suma una pregunta opcional", () => {
    const longer = formOf(TEMA, RECURSOS, MODALIDAD, NOTA, question("observaciones", { tipo: "corta", obligatoria: false }))

    expect(syllabusImpact(longer, { state: "aprobado", answers: COMPLETE, sent: sent(FORM) }, WORD)).toEqual({ ...SAME, affected: true, backToDraft: true, answers: COMPLETE })
  })

  it("uno aprobado que se envió con el tipo anterior de «Elegir una» sigue igual", () => {
    const earlier = { secciones: FORM.secciones.map((section) => ({ ...section, preguntas: section.preguntas.map((item) => (item.tipo === "desplegable" ? { ...item, tipo: "opciones" } : item)) })) }

    expect(syllabusImpact(FORM, { state: "aprobado", answers: COMPLETE, sent: sent(earlier) }, WORD)).toEqual({ ...SAME, answers: COMPLETE })
  })

  it("uno en revisión sigue igual cuando solo cambió la ayuda de una pregunta", () => {
    const helped = formOf({ ...TEMA, ayuda: "Escriba el tema" }, RECURSOS, MODALIDAD, NOTA)

    expect(syllabusImpact(helped, { state: "en_revision", answers: COMPLETE, sent: sent(FORM) }, WORD)).toEqual({ ...SAME, answers: COMPLETE })
  })

  it("uno aprobado sigue igual cuando solo cambió si la IA puede leer una sección", () => {
    const unread = { ...FORM, secciones: FORM.secciones.map((section) => ({ ...section, ia_puede_leer: false })) }

    expect(syllabusImpact(unread, { state: "aprobado", answers: COMPLETE, sent: sent(FORM) }, WORD)).toEqual({ ...SAME, answers: COMPLETE })
  })

  it("uno aprobado vuelve a borrador cuando su Word de envío no es el actual; el mismo archivo con otro registro no cuenta", () => {
    expect(syllabusImpact(FORM, { state: "aprobado", answers: COMPLETE, sent: sent(FORM, OLD_WORD) }, WORD)).toEqual({ ...SAME, affected: true, backToDraft: true, answers: COMPLETE })
    expect(syllabusImpact(FORM, { state: "aprobado", answers: COMPLETE, sent: sent(FORM, { ...OLD_WORD, sha256: WORD.sha256 }) }, WORD)).toMatchObject({ affected: false })
  })

  it("un borrador con otro Word y otro formulario sigue en borrador sin perder nada", () => {
    const renamed = formOf({ ...TEMA, nombre: "Tema central" }, RECURSOS, MODALIDAD, NOTA)

    expect(syllabusImpact(renamed, { state: "borrador", answers: COMPLETE, sent: sent(FORM, OLD_WORD) }, WORD)).toEqual({ ...SAME, answers: COMPLETE })
  })

  it("un borrador sigue perdiendo solo las respuestas que el formulario nuevo ya no acepta, aunque su envío fuera distinto", () => {
    expect(syllabusImpact(formOf(RECURSOS, MODALIDAD, NOTA), { state: "borrador", answers: COMPLETE, sent: sent(FORM, OLD_WORD) }, WORD)).toEqual({
      ...SAME,
      affected: true,
      lost: true,
      answers: { recursos: ["Aula", "Laboratorio"], modalidad: "Presencial" },
    })
  })

  it("sin un formulario de envío que se pueda leer, solo cuentan las reglas de siempre", () => {
    const renamed = formOf({ ...TEMA, nombre: "Tema central" }, RECURSOS, MODALIDAD, NOTA)

    expect(syllabusImpact(renamed, { state: "en_revision", answers: COMPLETE, sent: sent({ secciones: "rota" }) }, WORD)).toMatchObject({ affected: false })
    expect(syllabusImpact(renamed, { state: "en_revision", answers: COMPLETE, sent: sent(null) }, WORD)).toMatchObject({ affected: false })
  })
})

describe("el resumen de los sílabos afectados", () => {
  const impact = (overrides: Partial<SyllabusImpact>): SyllabusImpact => ({ ...SAME, answers: {}, ...overrides })

  it("no cuenta nada cuando nadie está afectado", () => {
    expect(impactSummary([{ career: "Software", impact: impact({}) }])).toEqual(NO_IMPACT)
    expect(impactSummary([])).toEqual(NO_IMPACT)
  })

  it("una errata corregida se confirma aunque nadie pierda nada, con cuántos sílabos la eligieron", () => {
    const corrected = [{ clave: "campus", before: "Alpachca", now: "Alpachaca" }]
    const summary = impactSummary([{ career: "Software", impact: impact({ corrected, moved: true }) }, { career: "Redes", impact: impact({ corrected, moved: true }) }, { career: "Redes", impact: impact({}) }])

    expect(summary).toMatchObject({ affected: true, in_progress: 3, keep: 1, lose: 0, back_to_draft: 0, questions: [], options: [{ before: "Alpachca", now: "Alpachaca", syllabi: 2 }] })
  })

  it("cuenta los considerados, los que siguen igual, los que pierden respuestas y los que vuelven a borrador, por carrera", () => {
    expect(
      impactSummary([
        { career: "Software", impact: impact({}) },
        { career: "Software", impact: impact({ affected: true, lost: true, lostQuestions: ["Tema", "Recursos"] }) },
        { career: "Redes", impact: impact({ affected: true, lost: true, lostQuestions: ["Tema"], backToDraft: true }) },
      ]),
    ).toEqual({
      affected: true,
      counted: true,
      in_progress: 3,
      keep: 1,
      lose: 2,
      back_to_draft: 1,
      questions: [
        { name: "Tema", syllabi: 2 },
        { name: "Recursos", syllabi: 1 },
      ],
      options: [],
      careers: [
        { name: "Redes", in_progress: 1, keep: 0, lose: 1, back_to_draft: 1 },
        { name: "Software", in_progress: 2, keep: 1, lose: 1, back_to_draft: 0 },
      ],
    })
  })
})
