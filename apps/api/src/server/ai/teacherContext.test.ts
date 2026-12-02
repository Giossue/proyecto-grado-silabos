// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { PhpRecord } from "../configuration/phpValues"
import { draftDocument } from "../syllabus/draftField"
import { applyToTarget, assistantSnapshot, SYSTEM_DATA, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import {
  answerSpace,
  coordinationWrites,
  docOf,
  fieldByKey,
  line,
  para,
  snapshotOf,
  SYSTEM_VARIABLES,
  TEACHER_EMAIL,
  TEACHER_NAME,
  teacherWorld,
  teacherWrites,
  templatesOf,
  variableNode,
  words,
  type TeacherWorld,
} from "./teacherTesting"

const keys = (snapshot: AssistantSnapshot) => snapshot.fields.map((readable) => readable.field.key)
const readableOf = (snapshot: AssistantSnapshot, key: string): ReadableField => snapshot.fields.find((readable) => readable.field.key === key)!
const targetNames = (snapshot: AssistantSnapshot, key: string) => readableOf(snapshot, key).targets.map((target) => `${target.name}:${target.kind}`)
const LEFT = { textAlign: "left" }

function withContent(world: TeacherWorld, key: string, content: PhpRecord): void {
  fieldByKey(world.template, key).content = content
}

function writeBlock(world: TeacherWorld, key: string, value: PhpRecord): void {
  const content = structuredClone(fieldByKey(world.template, key).content) as { content: { attrs: PhpRecord }[] }
  content.content[0].attrs.value = value
  teacherWrites(world, key, content)
}

function applied(snapshot: AssistantSnapshot, key: string, name: string, text: string) {
  const readable = readableOf(snapshot, key)
  return applyToTarget(snapshot, readable, readable.targets.find((target) => target.name === name)!, text)
}

describe("what the teacher assistant is given about the subject", () => {
  it("is the name, code, cycle, career, curriculum, prerequisites with their names, hours, credits and weeks", async () => {
    const snapshot = await snapshotOf(teacherWorld())

    expect(snapshot.subject).toEqual({
      asignatura: "Redes de computadoras",
      codigo: "SW-701",
      ciclo: "7",
      carrera: "Software",
      malla: "Malla SW-8",
      prerrequisitos: ["SW-601 Sistemas operativos"],
      horas_docencia: "48",
      horas_practicas: "32",
      horas_autonomas: "64",
      horas_totales: "144",
      creditos: "3",
      semanas: "16",
    })
    expect(snapshot.fields).toEqual([])
  })

  it("takes the weeks of a syllabus that stored them with the earlier name", async () => {
    const world = teacherWorld()
    world.context = { subject: { name: "Redes" }, offering: { teaching_weeks: 15 } }

    expect((await snapshotOf(world)).subject.semanas).toBe("15")
  })

  it("takes the prerequisites from the stored codes when the curriculum cannot be read", async () => {
    const world = teacherWorld()
    world.curriculum = null

    const subject = (await snapshotOf(world)).subject
    expect(subject.prerrequisitos).toEqual(["SW-601"])
    expect(subject.malla).toBe("Malla SW-8")
  })

  it("prefers the live prerequisites of the curriculum over the stored copy", async () => {
    const world = teacherWorld()
    world.curriculum!.subjects.find((subject) => subject.code === "SW-701")!.prerequisites = ["SW-601", "SW-602"]

    expect((await snapshotOf(world)).subject.prerrequisitos).toEqual(["SW-601 Sistemas operativos", "SW-602 Inteligencia artificial"])
  })
})

describe("the fields the teacher assistant reads", () => {
  it("are those with permission that this teacher may edit in this syllabus", async () => {
    const world = teacherWorld(["asignatura", "descripcion", "objetivo_general", "indicadores_evaluacion"])

    expect(keys(await snapshotOf(world))).toEqual(["descripcion", "objetivo_general"])
  })

  it("ignore an old value Coordination saved for the subject, which no longer exists", async () => {
    const world = teacherWorld(["objetivo_general"])
    coordinationWrites(world, "objetivo_general", { ...docOf(line("Texto cerrado.")), attrs: { teacherLocked: true } })

    const snapshot = await snapshotOf(world)

    expect(keys(snapshot)).toEqual(["objetivo_general"])
    expect(readableOf(snapshot, "objetivo_general").text).not.toContain("Texto cerrado.")
  })

  it("leave out a field a condition hides from the teacher", async () => {
    const world = teacherWorld(["descripcion", "objetivo_general"])
    const control = { type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: "o2", id: "usa_laboratorio" } }
    teacherWrites(world, "nombre_campus", docOf(para(control)))
    world.template.definition.field_conditions = { descripcion: { response: "usa_laboratorio", options: ["o1"] } }

    expect(keys(await snapshotOf(world))).toEqual(["objetivo_general"])
  })

  it("leave out any field whose stored value, template text or career text holds disability data", async () => {
    const identification = { type: "documentBlock", attrs: { kind: "identificacion", props: [], value: [] } }
    const disability = { type: "documentBlock", attrs: { kind: "bibliografia", props: [], value: { disability: { answer: "si", description: "DATO-PROTEGIDO" } } } }
    const world = teacherWorld(["descripcion", "objetivo_general", "metodologia", "bibliografia", "tecnicas_ensenanza"])
    teacherWrites(world, "descripcion", docOf(identification))
    teacherWrites(world, "bibliografia", docOf(disability))
    withContent(world, "tecnicas_ensenanza", docOf(identification, para(answerSpace())))
    const careerText = { [fieldByKey(world.template, "metodologia").id]: docOf(identification, para(answerSpace())) }

    const snapshot = assistantSnapshot({
      template: world.template,
      templates: { ...(await templatesOf(world)), ...careerText },
      values: world.values,
      allowedKeys: world.allowed,
      academicContext: world.context,
      curriculum: world.curriculum,
      documents: world.documents,
    })

    expect(keys(snapshot)).toEqual(["objetivo_general"])
    expect(JSON.stringify(snapshot.fields)).not.toContain("DATO-PROTEGIDO")
  })

  it("never resolve a system variable written in the template text or in the stored value of a field", async () => {
    const world = teacherWorld(["descripcion", "objetivo_general"])
    withContent(world, "descripcion", docOf(para(words("Elabora: "), ...SYSTEM_VARIABLES.map(variableNode)), line("")))
    teacherWrites(world, "objetivo_general", docOf(para(words("Responsable: "), ...SYSTEM_VARIABLES.map(variableNode))))

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "descripcion").text).toContain(`Elabora: ${SYSTEM_DATA.repeat(SYSTEM_VARIABLES.length)}`)
    expect(readableOf(snapshot, "objetivo_general").text).toBe(`Responsable: ${SYSTEM_DATA.repeat(SYSTEM_VARIABLES.length)}`)
    const given = JSON.stringify({ subject: snapshot.subject, texts: snapshot.fields.map((readable) => [readable.sectionTitle, readable.label, readable.text, readable.targets]) })
    for (const forbidden of [TEACHER_NAME, TEACHER_EMAIL, "Firma del docente", "NOMBRE DEL DOCENTE", ...SYSTEM_VARIABLES]) expect(given).not.toContain(forbidden)
  })

  it("include a readable table as text with its headings and what was written", async () => {
    const world = teacherWorld(["unidades"])
    const content = structuredClone(fieldByKey(world.template, "unidades").content) as { content: { attrs: PhpRecord }[] }
    content.content[0].attrs.value = { unidades: [{ nombre: "Capa de enlace", semanas: "4" }] }
    teacherWrites(world, "unidades", content)

    const readable = readableOf(await snapshotOf(world), "unidades")

    expect(readable.text).toContain("Nombre de la unidad")
    expect(readable.text).toContain("Capa de enlace")
    expect(readable.targets).toEqual([])
  })

  it("number each entry of the specific objectives and mark the empty ones", async () => {
    const world = teacherWorld(["objetivos_especificos"])
    writeBlock(world, "objetivos_especificos", { objetivos: ["Analizar datos", "", "Diseñar redes"] })

    const readable = readableOf(await snapshotOf(world), "objetivos_especificos")

    expect(readable.text).toBe("Objetivo 1: Analizar datos\nObjetivo 2: [vacío]\nObjetivo 3: Diseñar redes")
  })

  it("number the learning results and the units, with the result column of each unit", async () => {
    const world = teacherWorld(["resultados_aprendizaje", "unidades"])
    writeBlock(world, "resultados_aprendizaje", { resultados: ["Configura redes", ""] })
    writeBlock(world, "unidades", { unidades: [{ nombre: "Capa de enlace", resultado: "Configura redes", semanas: [] }, { nombre: "", resultado: "", semanas: [] }] })

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "resultados_aprendizaje").text).toBe("Resultado 1: Configura redes\nResultado 2: [vacío]")
    const units = readableOf(snapshot, "unidades").text
    expect(units).toContain("Unidad 1:\n  Nombre de la unidad: Capa de enlace\n  Resultados de aprendizaje: Configura redes")
    expect(units).toContain("Unidad 2:\n  Nombre de la unidad: [vacío]\n  Resultados de aprendizaje: [vacío]")
  })

  it("explain the limits of each list, how lists are linked and the help of each entry", async () => {
    const world = teacherWorld(["objetivos_especificos", "resultados_aprendizaje", "unidades"])

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "objetivos_especificos").rules).toEqual([
      "Objetivos: de 1 a 8 entradas de hasta 1000 caracteres.",
      "Ayuda de cada objetivo: Escribe un objetivo específico.",
    ])
    expect(readableOf(snapshot, "resultados_aprendizaje").rules).toEqual([
      "Resultados: de 1 a 8 entradas de hasta 1000 caracteres.",
      "Debe tener tantas entradas como objetivos_especificos/objetivos: la entrada N va con la N de esa lista.",
      "Ayuda de cada resultado: Cada resultado se redacta a partir del objetivo específico con el mismo número (punto 3).",
    ])
    expect(readableOf(snapshot, "unidades").rules).toContain("«Resultados de aprendizaje» copia sola la entrada N de resultados_aprendizaje/resultados en la fila N: no se escribe aparte.")
  })

  it("carry the help of the field written in the template", async () => {
    const world = teacherWorld(["correquisitos_asignatura", "descripcion"])

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "correquisitos_asignatura").help).toBe("Si la asignatura no tiene correquisitos, escriba «Ninguno».")
    expect(readableOf(snapshot, "descripcion").help).toBeNull()
  })

  it("show the campus options and which one was chosen", async () => {
    const world = teacherWorld(["nombre_campus"])
    const options = "(opciones: Matriz Dr. Gabriel Galarza López; Laguacoto; CENI (Centro de Eventos Nacionales e Internacionales); Extensión San Miguel; Sede Chimbo)"
    expect(readableOf(await snapshotOf(world), "nombre_campus").text).toBe(`[sin elegir] ${options}`)

    const chosen = structuredClone(fieldByKey(world.template, "nombre_campus").content) as { content: { content: { attrs: PhpRecord }[] }[] }
    chosen.content[0].content[0].attrs.value = "laguacoto"
    teacherWrites(world, "nombre_campus", chosen)
    const readable = readableOf(await snapshotOf(world), "nombre_campus")
    expect(readable.text).toBe(`Laguacoto ${options}`)
    expect(readable.targets).toEqual([])
  })

  it("show the contribution level of each row of table 9 and its options", async () => {
    const world = teacherWorld(["contribucion_perfil"])
    writeBlock(world, "contribucion_perfil", { filas: [{ resultado: "Configura redes", nivel: "alta", perfil: "" }, { resultado: "", nivel: "", perfil: "" }] })

    const text = readableOf(await snapshotOf(world), "contribucion_perfil").text

    expect(text).toContain("Opciones de «Nivel de contribución»: ALTA (A); MEDIA (M); BAJA (B)")
    expect(text).toContain("Resultado 1:\n  Resultados de aprendizaje de la asignatura: Configura redes\n  Nivel de contribución: ALTA (A)")
    expect(text).toContain("Resultado 2:\n  Resultados de aprendizaje de la asignatura: [vacío]\n  Nivel de contribución: [sin elegir]")
  })
})

describe("the order of the sections the teacher fills", () => {
  it("names the first section with an empty required field and marks empty fields and those of later sections", async () => {
    const world = teacherWorld(["nombre_campus", "correquisitos_asignatura", "objetivo_general", "descripcion"])
    teacherWrites(world, "descripcion", docOf(line("Estudia las redes.")))

    const snapshot = await snapshotOf(world)

    expect(snapshot.firstIncomplete).toBe("1. Identificación institucional")
    expect(readableOf(snapshot, "nombre_campus")).toMatchObject({ empty: true, locked: false })
    expect(readableOf(snapshot, "correquisitos_asignatura")).toMatchObject({ empty: false, locked: false })
    expect(readableOf(snapshot, "descripcion")).toMatchObject({ empty: false, locked: true })
    expect(readableOf(snapshot, "objetivo_general")).toMatchObject({ empty: true, locked: true })
  })

  it("counts required fields the assistant may not read, but never a field a condition hides", async () => {
    const world = teacherWorld(["objetivo_general"])
    world.template.sections = world.template.sections.filter((section) => section.title === "3. Objetivo(s) de la asignatura")
    const control = { type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: "o2", id: "usa_lista" } }
    teacherWrites(world, "objetivo_general", docOf(para(control)))

    expect((await snapshotOf(world)).firstIncomplete).toBe("3. Objetivo(s) de la asignatura")

    world.template.definition.field_conditions = { objetivos_especificos: { response: "usa_lista", options: ["o1"] } }
    expect((await snapshotOf(world)).firstIncomplete).toBeNull()
  })

  it("has no incomplete section when every required field has text", async () => {
    const world = teacherWorld(["objetivo_general"])
    world.template.sections = world.template.sections.filter((section) => section.title === "3. Objetivo(s) de la asignatura")
    teacherWrites(world, "objetivo_general", docOf(line("Comprender las redes.")))
    writeBlock(world, "objetivos_especificos", { objetivos: ["Analizar datos"] })

    const snapshot = await snapshotOf(world)

    expect(snapshot.firstIncomplete).toBeNull()
    expect(readableOf(snapshot, "objetivo_general")).toMatchObject({ empty: false, locked: false })
  })
})

describe("the options Coordination prepared for the career", () => {
  it("are given for the field and for each text column of its table, in order and without repeats", async () => {
    const world = teacherWorld(["habilidades_blandas", "unidades", "descripcion"])
    world.optionBank = [
      { id: "o1", options: ["Trabajo en equipo", "Comunicación"], targets: ["habilidades_blandas"] },
      { id: "o2", options: ["Comunicación", "Liderazgo"], targets: ["habilidades_blandas", "unidades/unidades.semanas.contenidos"] },
    ]

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "habilidades_blandas").options).toEqual([{ label: "Habilidades blandas", options: ["Trabajo en equipo", "Comunicación", "Liderazgo"] }])
    expect(readableOf(snapshot, "unidades").options).toEqual([{ label: "Unidades — Contenidos temáticos", options: ["Comunicación", "Liderazgo"] }])
    expect(readableOf(snapshot, "descripcion").options).toEqual([])
  })
})

describe("where the teacher assistant may propose text", () => {
  it("offers the whole field when the teacher writes all of it", async () => {
    const world = teacherWorld(["descripcion", "conducta_etica"])

    const snapshot = await snapshotOf(world)

    expect(targetNames(snapshot, "descripcion")).toEqual(["descripcion:campo"])
    expect(targetNames(snapshot, "conducta_etica")).toEqual(["conducta_etica:campo"])
    expect(readableOf(snapshot, "conducta_etica").text).toContain("Se aplicará el código de ética")
  })

  it("never offers to replace a whole text that has a protected table or system data", async () => {
    const world = teacherWorld(["contribucion_perfil", "descripcion"])
    teacherWrites(world, "descripcion", docOf(para(variableNode("nombre_docente"))))

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "contribucion_perfil").text).toContain("ALTA (A)")
    expect(targetNames(snapshot, "contribucion_perfil")).toEqual([])
    expect(targetNames(snapshot, "descripcion")).toEqual([])
  })

  it("offers only the free text spaces of a field whose template asks for answers, wherever they are", async () => {
    const world = teacherWorld(["descripcion"])
    const choice = { type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }], value: null } }
    const cell = (...content: unknown[]) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content })
    withContent(
      world,
      "descripcion",
      docOf(
        line("Texto de Coordinación."),
        para(words("Enfoque: "), answerSpace()),
        para(choice),
        { type: "table", content: [{ type: "tableRow", content: [cell(para(words("Celda fija"))), cell(para(answerSpace()))] }] },
      ),
    )

    const snapshot = await snapshotOf(world)

    expect(targetNames(snapshot, "descripcion")).toEqual(["descripcion#1:espacio", "descripcion#2:espacio"])
    expect(readableOf(snapshot, "descripcion").text).toContain("Texto de Coordinación.")
    expect(readableOf(snapshot, "descripcion").text).toContain("Enfoque: [destino descripcion#1: vacío]")
    expect(readableOf(snapshot, "descripcion").text).toContain("Celda fija | [destino descripcion#2: vacío]")
  })

  it("offers an empty line between fixed text, but not an empty table cell", async () => {
    const world = teacherWorld(["descripcion"])
    const header = { type: "tableHeader", attrs: { colspan: 1, rowspan: 1 }, content: [para(words("Criterio"))] }
    const empty = { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [para()] }
    withContent(world, "descripcion", docOf(line("Antes."), line(""), line("Después."), para(answerSpace()), { type: "table", content: [{ type: "tableRow", content: [header] }, { type: "tableRow", content: [empty] }] }))

    expect(targetNames(await snapshotOf(world), "descripcion")).toEqual(["descripcion#1:espacio", "descripcion#2:espacio"])
  })

  it("offers the whole field of Coordinación text the teacher may edit", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Antes."), line(""), line("Después.")))

    expect(targetNames(await snapshotOf(world), "descripcion")).toEqual(["descripcion:campo"])
  })
})

describe("a field whose stored value is not shaped like its spaces", () => {
  it("offers the whole field when the stored value is the untouched template text", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Solo texto fijo.")))
    teacherWrites(world, "descripcion", docOf(line("Solo texto fijo.")))
    const snapshot = await snapshotOf(world)

    expect(targetNames(snapshot, "descripcion")).toEqual(["descripcion:campo"])
    const { value } = applied(snapshot, "descripcion", "descripcion", "Añadido") as { value: PhpRecord }
    const { field } = readableOf(snapshot, "descripcion")
    expect(draftDocument(field, snapshot.templates[field.id], value, snapshot.template.definition)).toEqual(value)
  })

  it("reads an older stored text as the teacher's own and offers the whole field", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Fijo nuevo."), line("")))
    teacherWrites(world, "descripcion", docOf(line("Texto anterior que ya no encaja.")))

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "descripcion").text).toBe("Texto anterior que ya no encaja.")
    expect(targetNames(snapshot, "descripcion")).toEqual(["descripcion:campo"])
  })
})

describe("placing a proposal in a field", () => {
  const closing = async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Texto de Coordinación."), para(words("Enfoque: "), answerSpace()), para(words("Cierre: "), answerSpace({ maxLength: 20 }))))
    const written = structuredClone((await snapshotOf(world)).templates[fieldByKey(world.template, "descripcion").id]) as unknown as { content: { content: { attrs?: PhpRecord }[] }[] }
    written.content[1].content[1].attrs!.value = "Lo que ya escribió el docente"
    teacherWrites(world, "descripcion", written)
    return snapshotOf(world)
  }

  it("fills one space and keeps the rest of the field as it is", async () => {
    const snapshot = await closing()
    const before = readableOf(snapshot, "descripcion").document

    const outcome = applied(snapshot, "descripcion", "descripcion#2", "Propuesta corta")

    const expected = structuredClone(before) as unknown as { content: { content: { attrs?: PhpRecord }[] }[] }
    expected.content[2].content[1].attrs!.value = "Propuesta corta"
    expect(outcome).toEqual({ value: expected })
    expect(JSON.stringify(outcome)).toContain("Lo que ya escribió el docente")
  })

  it("answers with a value the draft save accepts and stores unchanged", async () => {
    const snapshot = await closing()
    const readable = readableOf(snapshot, "descripcion")
    const outcome = applied(snapshot, "descripcion", "descripcion#2", "Propuesta corta") as { value: PhpRecord }

    expect(draftDocument(readable.field, snapshot.templates[readable.field.id], outcome.value, snapshot.template.definition)).toEqual(outcome.value)
  })

  it("ignores the character limit a space had and offers it up to the internal cap", async () => {
    const snapshot = await closing()
    const long = "Una propuesta demasiado larga para el espacio"

    expect(readableOf(snapshot, "descripcion").targets.map((target) => target.maxCharacters)).toEqual([3000, 3000])
    const outcome = applied(snapshot, "descripcion", "descripcion#2", long) as { value: PhpRecord }
    expect(JSON.stringify(outcome.value)).toContain(long)
  })

  it("refuses a text the draft save rules refuse for that space", async () => {
    expect(applied(await closing(), "descripcion", "descripcion#2", "a".repeat(3001))).toEqual({
      problem: "Escriba una respuesta de hasta 3000 caracteres.",
    })
  })

  it("ignores a character limit saved before for the field", async () => {
    const world = teacherWorld(["descripcion"])
    world.template.definition.field_limits = { descripcion: 10 }
    world.template.definition.teacher_fields = [...((world.template.definition.teacher_fields as string[] | undefined) ?? []), "descripcion"]
    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "descripcion")).not.toHaveProperty("limit")
    const { value } = applied(snapshot, "descripcion", "descripcion", "Un texto que pasa el límite") as { value: PhpRecord }
    expect(JSON.stringify(value)).toContain("Un texto que pasa el límite")
  })

  it("writes plain paragraphs and lists, never marks, variables or other nodes", async () => {
    const snapshot = await snapshotOf(teacherWorld(["descripcion"]))

    const outcome = applied(
      snapshot,
      "descripcion",
      "descripcion",
      'La asignatura estudia redes.\n\n- Modelo OSI\n• Direccionamiento\n1. Primero\n2) Segundo\n<span data-variable="nombre_docente"></span> **negrita**\u0007',
    )

    const item = (value: string) => ({ type: "listItem", content: [{ type: "paragraph", attrs: LEFT, content: [words(value)] }] })
    const block = (value: string) => ({ type: "paragraph", attrs: LEFT, content: [words(value)] })
    expect(outcome).toEqual({
      value: {
        type: "doc",
        content: [
          block("La asignatura estudia redes."),
          { type: "bulletList", content: [item("Modelo OSI"), item("Direccionamiento")] },
          { type: "orderedList", content: [item("Primero"), item("Segundo")] },
          block('<span data-variable="nombre_docente"></span> **negrita**'),
        ],
        attrs: { ownText: true },
      },
    })
  })

  it("keeps the line breaks of a text placed in an empty line", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Antes."), line(""), line("Después."), para(answerSpace())))

    const outcome = applied(await snapshotOf(world), "descripcion", "descripcion#1", "Uno\nDos") as { value: { content: PhpRecord[] } }

    expect(outcome.value.content.slice(0, 3)).toEqual([
      { type: "paragraph", attrs: LEFT, content: [words("Antes.")] },
      { type: "paragraph", attrs: LEFT, content: [words("Uno"), { type: "hardBreak" }, words("Dos")] },
      { type: "paragraph", attrs: LEFT, content: [words("Después.")] },
    ])
  })

  it("refuses an empty text and a text that smuggles a table", async () => {
    const snapshot = await snapshotOf(teacherWorld(["descripcion"]))

    expect(applied(snapshot, "descripcion", "descripcion", " \n \n")).toEqual({ problem: "Escriba el texto de la propuesta." })
    expect(applied(snapshot, "descripcion", "descripcion", '<div data-block="identificacion"></div>')).toEqual({ problem: "El texto de la propuesta no es válido." })
  })
})

describe("a proposal for one entry of a list", () => {
  const objectives = async () => {
    const world = teacherWorld(["objetivos_especificos"])
    writeBlock(world, "objetivos_especificos", { objetivos: ["Analizar datos", "", "Diseñar redes"] })
    return snapshotOf(world)
  }

  it("has a target per entry, up to the most the list admits, with its current text and its limit", async () => {
    const snapshot = await objectives()

    const targets = readableOf(snapshot, "objetivos_especificos").targets
    expect(targets.map((target) => `${target.name}:${target.kind}`)).toEqual(Array.from({ length: 8 }, (_, index) => `Objetivo ${index + 1}:entrada`))
    expect(targets.slice(0, 4).map((target) => [target.text, target.maxCharacters, target.entry?.listed])).toEqual([
      ["Analizar datos", 1000, true],
      ["", 1000, true],
      ["Diseñar redes", 1000, true],
      ["", 1000, true],
    ])
    expect(targets[4].entry?.listed).toBe(false)
  })

  it("is placed only in that entry", async () => {
    const outcome = applied(await objectives(), "objetivos_especificos", "Objetivo 2", "Comparar protocolos") as { value: { content: { attrs: PhpRecord }[] } }

    expect(outcome.value.content[0].attrs.value).toEqual({ objetivos: ["Analizar datos", "Comparar protocolos", "Diseñar redes"] })
  })

  it("is refused over the limit of an entry", async () => {
    expect(applied(await objectives(), "objetivos_especificos", "Objetivo 2", "a".repeat(1001))).toEqual({ problem: "Escriba hasta 1000 caracteres en Objetivo 2." })
  })
})
