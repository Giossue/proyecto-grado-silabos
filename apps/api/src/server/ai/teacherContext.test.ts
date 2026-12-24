// @vitest-environment node
import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { describe, expect, it } from "vitest"
import type { PhpRecord } from "../configuration/phpValues"
import { markTeacherChoice } from "../configuration/teacherText"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { officialDefinition } from "../configuration/officialTemplate"
import { assistantSnapshot, OMITTED, readAssistantSnapshot, SYSTEM_DATA, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import {
  answerSpace,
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

function withContent(world: TeacherWorld, key: string, content: PhpRecord): void {
  fieldByKey(world.template, key).content = content
}

function writeBlock(world: TeacherWorld, key: string, value: PhpRecord): void {
  const content = structuredClone(fieldByKey(world.template, key).content) as { content: { attrs: PhpRecord }[] }
  content.content[0].attrs.value = value
  teacherWrites(world, key, content)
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
    })
    expect(snapshot.fields).toEqual([])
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
    const given = JSON.stringify({ subject: snapshot.subject, texts: snapshot.fields.map((readable) => [readable.sectionTitle, readable.label, readable.text, readable.help, readable.rules]) })
    for (const forbidden of [TEACHER_NAME, TEACHER_EMAIL, "Firma del docente", "NOMBRE DEL DOCENTE", ...SYSTEM_VARIABLES]) expect(given).not.toContain(forbidden)
  })

  it("read an older stored text that no longer fits the spaces of the field as the teacher's own", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(line("Fijo nuevo."), line("")))
    teacherWrites(world, "descripcion", docOf(line("Texto anterior que ya no encaja.")))

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe("Texto anterior que ya no encaja.")
  })

  it("include a readable table as text with its headings and what was written", async () => {
    const world = teacherWorld(["unidades"])
    const content = structuredClone(fieldByKey(world.template, "unidades").content) as { content: { attrs: PhpRecord }[] }
    content.content[0].attrs.value = { unidades: [{ nombre: "Capa de enlace", semanas: "4" }] }
    teacherWrites(world, "unidades", content)

    const readable = readableOf(await snapshotOf(world), "unidades")

    expect(readable.text).toContain("Nombre de la unidad")
    expect(readable.text).toContain("Capa de enlace")
  })

  it("number each entry of the specific objectives and mark the empty ones", async () => {
    const world = teacherWorld(["objetivos_especificos"])
    writeBlock(world, "objetivos_especificos", { objetivos: ["Analizar datos", "", "Diseñar redes"] })

    const readable = readableOf(await snapshotOf(world), "objetivos_especificos")

    expect(readable.text).toBe("Objetivo 1: Analizar datos\nObjetivo 2: [vacío] (ejemplo que se ve en el recuadro vacío: Escribe un objetivo específico.)\nObjetivo 3: Diseñar redes")
  })

  it("number the learning results and the units, with the result column of each unit", async () => {
    const world = teacherWorld(["resultados_aprendizaje", "unidades"])
    writeBlock(world, "resultados_aprendizaje", { resultados: ["Configura redes", ""] })
    writeBlock(world, "unidades", { unidades: [{ nombre: "Capa de enlace", resultado: "Configura redes", semanas: [] }, { nombre: "", resultado: "", semanas: [] }] })

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "resultados_aprendizaje").text).toBe(
      "Resultado 1: Configura redes\nResultado 2: [vacío] (ejemplo que se ve en el recuadro vacío: Cada resultado se redacta a partir del objetivo específico con el mismo número (punto 3).)",
    )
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
    expect(readableOf(snapshot, "unidades").text).toContain("Semana 1:\n    Contenidos temáticos: [vacío] (ejemplo que se ve en el recuadro vacío: Tema(s): Subtemas)")
  })

  it("carry the help of the field written in the template", async () => {
    const world = teacherWorld(["correquisitos_asignatura", "descripcion"])

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "correquisitos_asignatura").help).toBe("Si la asignatura no tiene correquisitos, escriba «Ninguno».")
    expect(readableOf(snapshot, "descripcion").help).toBeNull()
  })

  it("show the campus options and which one was chosen", async () => {
    const world = teacherWorld(["nombre_campus"])
    const options = "(opciones: Matriz Dr. Gabriel Galarza López · Laguacoto · CENI (Centro de Eventos Nacionales e Internacionales) · Extensión San Miguel · Sede Chimbo)"
    expect(readableOf(await snapshotOf(world), "nombre_campus").text).toBe(`[sin elegir] ${options}`)

    const chosen = structuredClone(fieldByKey(world.template, "nombre_campus").content) as { content: { content: { attrs: PhpRecord }[] }[] }
    chosen.content[0].content[0].attrs.value = "laguacoto"
    teacherWrites(world, "nombre_campus", chosen)
    const readable = readableOf(await snapshotOf(world), "nombre_campus")
    expect(readable.text).toBe(`Laguacoto ${options}`)
  })

  it("show the contribution level of each row of table 9 and its options", async () => {
    const world = teacherWorld(["contribucion_perfil"])
    writeBlock(world, "contribucion_perfil", { filas: [{ resultado: "Configura redes", nivel: "alta", perfil: "" }, { resultado: "", nivel: "", perfil: "" }] })

    const text = readableOf(await snapshotOf(world), "contribucion_perfil").text

    expect(text).toContain("Opciones de «Nivel de contribución»: ALTA (A) · MEDIA (M) · BAJA (B)")
    expect(text).not.toContain(";")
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

  it("counts a table or a list whose free text spaces are all unanswered as empty, like the form", async () => {
    const cell = () => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [para(answerSpace())] })
    const table = { type: "table", content: [{ type: "tableRow", content: [cell(), cell()] }, { type: "tableRow", content: [cell(), cell()] }] }
    const item = () => ({ type: "listItem", content: [para(answerSpace())] })
    const list = { type: "bulletList", content: [item(), item()] }
    for (const unanswered of [table, list]) {
      const world = teacherWorld(["objetivo_general"])
      world.template.sections = world.template.sections.filter((section) => section.title === "3. Objetivo(s) de la asignatura")
      withContent(world, "objetivo_general", docOf(unanswered))
      writeBlock(world, "objetivos_especificos", { objetivos: ["Analizar datos"] })

      const snapshot = await snapshotOf(world)

      expect(snapshot.firstIncomplete).toBe("3. Objetivo(s) de la asignatura")
      expect(readableOf(snapshot, "objetivo_general")).toMatchObject({ empty: true })
    }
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
  it("are given for the question where the teacher writes, in order and without repeats, never for the columns of a table", async () => {
    const world = teacherWorld(["habilidades_blandas", "unidades", "descripcion"])
    world.optionBank = [
      { id: "o1", options: ["Trabajo en equipo", "Comunicación"], targets: ["habilidades_blandas"] },
      { id: "o2", options: ["Comunicación", "Liderazgo"], targets: ["habilidades_blandas", "unidades/unidades.semanas.contenidos"] },
    ]

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "habilidades_blandas").options).toEqual([{ label: "Habilidades blandas", options: ["Trabajo en equipo", "Comunicación", "Liderazgo"] }])
    expect(readableOf(snapshot, "unidades").options).toEqual([])
    expect(readableOf(snapshot, "descripcion").options).toEqual([])
  })
})

describe("the corrections the teacher was asked for", () => {
  const comment = (field_key: string, text: string, extra: Partial<CorrectionComment> = {}): CorrectionComment => ({ section_key: "objetivos", field_key, label: field_key, part: null, quote: null, text, ...extra })

  it("go with the field they are about, with its part and the words they point to", async () => {
    const world = teacherWorld(["descripcion", "objetivo_general"])
    world.correction = { by: "Coordinación", note: "Revise la ortografía.", comments: [comment("objetivo_general", "Use un verbo medible.", { part: "Párrafo 1", quote: "Comprender" }), comment("objetivo_general", "Mencione la carrera.")] }

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "objetivo_general").corrections).toEqual([
      { part: "Párrafo 1", quote: "Comprender", text: "Use un verbo medible." },
      { part: null, quote: null, text: "Mencione la carrera." },
    ])
    expect(readableOf(snapshot, "descripcion").corrections).toEqual([])
    expect(snapshot.returned).toEqual({ by: "Coordinación", note: "Revise la ortografía.", unseen: 0 })
  })

  it("are only counted when the assistant cannot read their field or it is gone", async () => {
    const world = teacherWorld(["descripcion"])
    world.correction = { by: "Coordinación", note: null, comments: [comment("objetivo_general", "RESERVADO"), comment("campo_borrado", "RESERVADO"), comment("descripcion", "Sea más breve.")] }

    const snapshot = await snapshotOf(world)

    expect(snapshot.returned).toEqual({ by: "Coordinación", note: null, unseen: 2 })
    expect(JSON.stringify([snapshot.fields, snapshot.returned])).not.toContain("RESERVADO")
  })

  it("are left out whole when they speak of a disability", async () => {
    const world = teacherWorld(["descripcion"])
    world.correction = { by: "Coordinación", note: "La estudiante con DISCAPACIDAD visual necesita apoyo.", comments: [comment("descripcion", "Quite lo de la discapacidad de la estudiante.", { quote: "discapacidad auditiva" })] }

    const snapshot = await snapshotOf(world)

    expect(snapshot.returned!.note).toBe(OMITTED)
    expect(readableOf(snapshot, "descripcion").corrections).toEqual([{ part: null, quote: OMITTED, text: OMITTED }])
  })

  it("are read only while the syllabus is returned to the teacher", async () => {
    const asked: string[] = []
    const world = teacherWorld(["descripcion"])
    const snapshotIn = async (state: string) =>
      (await readAssistantSnapshot(
        {
          templates: { template: async () => world.template },
          values: async () => world.values,
          identification: async () => ({ context: world.context, parallelCode: null, parallelShift: null, teachers: [], formation: null, campus: null, corequisites: null }),
          academicContext: async () => world.context,
          curriculum: async () => null,
          documents: async () => null,
          allowedKeys: async () => world.allowed,
          correction: async (id) => (asked.push(id), { by: "Biblioteca", note: "Falta el ISBN.", comments: [] }),
        },
        { id: "s", state },
      ))!.returned

    expect(await snapshotIn("borrador")).toBeNull()
    expect(asked).toEqual([])
    expect(await snapshotIn("correccion_solicitada")).toEqual({ by: "Biblioteca", note: "Falta el ISBN.", unseen: 0 })
    expect(asked).toEqual(["s"])
  })
})

describe("what the teacher sees in the fields the assistant reads", () => {
  const choice = (kind: string, extra: PhpRecord = {}): PhpRecord => ({
    type: "response",
    attrs: { kind, options: [{ const: "o1", title: "Presencial" }, { const: "o2", title: "En línea" }, { const: "o3", title: "Híbrida" }], value: kind === "varias" ? [] : null, ...extra },
  })

  it("gives the help of a Coordinación field with the rule of the form, also from its single free text space", async () => {
    const world = teacherWorld(["descripcion", "correquisitos_asignatura"])
    withContent(world, "descripcion", docOf(para(answerSpace({ help: "Describa la asignatura en un párrafo." }))))

    const snapshot = await snapshotOf(world)

    expect(readableOf(snapshot, "descripcion").help).toBe("Describa la asignatura en un párrafo.")
    expect(readableOf(snapshot, "correquisitos_asignatura").help).toBe("Si la asignatura no tiene correquisitos, escriba «Ninguno».")
  })

  it("shows each free text and choice space as the form does, with its help, «Opcional» and the limits of a choice", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(
      world,
      "descripcion",
      docOf(
        line("Texto de Coordinación."),
        para(words("Enfoque: "), answerSpace({ help: "Escriba el enfoque de la asignatura" })),
        para(words("Notas: "), answerSpace({ required: false })),
        para(words("Modalidad: "), choice("varias", { help: "Marque las que use", minChoices: 1, maxChoices: 2, required: false })),
        para(words("Sede: "), choice("una")),
        para(words("Horario: "), choice("varias", { minChoices: 2, maxChoices: 2 })),
      ),
    )

    const text = readableOf(await snapshotOf(world), "descripcion").text

    expect(text).toBe(
      [
        "Texto de Coordinación.",
        "Enfoque: [espacio para escribir: Escriba el enfoque de la asignatura]",
        "Notas: [espacio para escribir: Opcional]",
        "Modalidad: [sin elegir] (opciones: Presencial · En línea · Híbrida) (ayuda: Marque las que use · Elija de 1 a 2 opciones · Opcional)",
        "Sede: [sin elegir] (opciones: Presencial · En línea · Híbrida)",
        "Horario: [sin elegir] (opciones: Presencial · En línea · Híbrida) (ayuda: Elija 2 opciones)",
      ].join("\n"),
    )
    expect(text).not.toContain("destino")
  })

  it("shows «Varias respuestas» with how many to write, and what the teacher wrote", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(
      world,
      "descripcion",
      docOf(
        para(words("Temas: "), answerSpace({ kind: "lista", value: [], help: "Uno por línea", minEntries: 2, maxEntries: 4 })),
        para(words("Notas: "), answerSpace({ kind: "lista", value: ["Primera", "Segunda"], required: false })),
      ),
    )

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      ["Temas: [respuestas sin escribir] (ayuda: Uno por línea · Escriba de 2 a 4 respuestas)", "Notas: Primera · Segunda (ayuda: Opcional)"].join("\n"),
    )
  })

  it("shows a date, a time and a linear scale with what they ask for, and what the teacher answered", async () => {
    const world = teacherWorld(["descripcion"])
    const space = (kind: string, extra: PhpRecord = {}): PhpRecord => answerSpace({ kind, value: kind === "escala" ? null : "", ...extra })
    withContent(
      world,
      "descripcion",
      docOf(
        para(words("Inicio: "), space("fecha", { help: "Primer día de clases" })),
        para(words("Hora: "), space("hora", { required: false })),
        para(words("Nivel: "), space("escala", { scaleMin: 0, scaleMax: 10, minLabel: "Nada", maxLabel: "Mucho" })),
        para(words("Agrado: "), space("escala")),
      ),
    )

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      [
        "Inicio: [fecha sin elegir] (ayuda: Primer día de clases)",
        "Hora: [hora sin escribir] (ayuda: Opcional)",
        "Nivel: [sin elegir] (escala de 0 a 10; 0: Nada; 10: Mucho)",
        "Agrado: [sin elegir] (escala de 1 a 5)",
      ].join("\n"),
    )

    const written = structuredClone((await snapshotOf(world)).templates[fieldByKey(world.template, "descripcion").id]) as unknown as { content: { content: { attrs?: PhpRecord }[] }[] }
    written.content[0].content[1].attrs!.value = "2027-03-01"
    written.content[1].content[1].attrs!.value = "07:30"
    written.content[2].content[1].attrs!.value = 8
    teacherWrites(world, "descripcion", written)

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      ["Inicio: 01-03-2027 (ayuda: Primer día de clases)", "Hora: 07:30 (ayuda: Opcional)", "Nivel: 8 (escala de 0 a 10; 0: Nada; 10: Mucho)", "Agrado: [sin elegir] (escala de 1 a 5)"].join("\n"),
    )
  })

  it("shows a short answer and a number with what they ask for, and what the teacher answered", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(
      world,
      "descripcion",
      docOf(
        para(words("Aula: "), answerSpace({ singleLine: true, help: "Nombre del aula" })),
        para(words("Horas: "), answerSpace({ kind: "numero", value: null, decimals: true })),
        para(words("Grupos: "), answerSpace({ kind: "numero", value: null, required: false })),
      ),
    )

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      [
        "Aula: [espacio para escribir: Nombre del aula · En una sola línea]",
        "Horas: [número sin escribir] (número con hasta 2 decimales)",
        "Grupos: [número sin escribir] (número entero) (ayuda: Opcional)",
      ].join("\n"),
    )

    const written = structuredClone((await snapshotOf(world)).templates[fieldByKey(world.template, "descripcion").id]) as unknown as { content: { content: { attrs?: PhpRecord }[] }[] }
    written.content[0].content[1].attrs!.value = "Laboratorio 3"
    written.content[1].content[1].attrs!.value = 12.5
    teacherWrites(world, "descripcion", written)

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      ["Aula: Laboratorio 3 (ayuda: Nombre del aula · En una sola línea)", "Horas: 12,5 (número con hasta 2 decimales)", "Grupos: [número sin escribir] (número entero) (ayuda: Opcional)"].join("\n"),
    )
  })

  it("shows what the teacher wrote or chose in a space, with the help the form keeps under it", async () => {
    const world = teacherWorld(["descripcion"])
    withContent(world, "descripcion", docOf(para(words("Enfoque: "), answerSpace({ help: "Escriba el enfoque" })), para(words("Modalidad: "), choice("varias", { help: "Marque las que use" }))))
    const written = structuredClone((await snapshotOf(world)).templates[fieldByKey(world.template, "descripcion").id]) as unknown as { content: { content: { attrs?: PhpRecord }[] }[] }
    written.content[0].content[1].attrs!.value = "Aprendizaje basado en proyectos"
    written.content[1].content[1].attrs!.value = ["o1", "o3"]
    teacherWrites(world, "descripcion", written)

    expect(readableOf(await snapshotOf(world), "descripcion").text).toBe(
      "Enfoque: Aprendizaje basado en proyectos (ayuda: Escriba el enfoque)\nModalidad: Presencial · Híbrida (opciones: Presencial · En línea · Híbrida) (ayuda: Marque las que use)",
    )
  })

  it("reads a field whose stored setup still carries the old «Insertar opción» options like one without them", async () => {
    const world = teacherWorld(["descripcion", "objetivo_general"])
    const descripcion = fieldByKey(world.template, "descripcion").id
    const snapshotWith = async (setup: PhpRecord) =>
      assistantSnapshot({ template: world.template, templates: { ...(await templatesOf(world)), [descripcion]: setup }, values: world.values, allowedKeys: world.allowed, academicContext: world.context, curriculum: world.curriculum, documents: world.documents })

    const old = await snapshotWith(markTeacherChoice(docOf(line("Enfoque:")), { kind: "una", options: ["Aula invertida", "Estudio de casos"] }))
    const plain = await snapshotWith(markTeacherChoice(docOf(line("Enfoque:")), null))

    expect(JSON.stringify(old.fields)).toBe(JSON.stringify(plain.fields))
    expect(JSON.stringify(old.fields)).not.toContain("Aula invertida")
  })
})

describe("the questions a system datum shows or hides", () => {
  it("are read by the hours of the subject, and the identification is asked for only when a condition needs it", async () => {
    const shownBy = (prueba: string) => ({ condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba, valor: "0" }] } })
    const question = (clave: string, rest: PhpRecord = {}) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true, ...rest })
    const read = async (preguntas: unknown[], hours: string) => {
      const asked: string[] = []
      const template = formTemplate({ id: "t", modifiedAt: null, definition: officialDefinition() }, storedForm({ secciones: [{ clave: "evaluacion", titulo: "Evaluación", preguntas }] }))
      const snapshot = await readAssistantSnapshot(
        {
          templates: { template: async () => template },
          values: async () => new Map(),
          identification: async (id) => (asked.push(id), { context: { subject: { hours_pae: hours } }, parallelCode: null, parallelShift: null, teachers: [], formation: null, campus: null, corequisites: null }),
          academicContext: async () => ({}),
          curriculum: async () => null,
          documents: async () => null,
          allowedKeys: async () => new Set(["con", "sin", "libre"]),
          correction: async () => null,
        },
        { id: "s", state: "borrador" },
      )
      return { keys: keys(snapshot!), asked }
    }
    const both = [question("con", shownBy("mayor")), question("sin", shownBy("igual"))]

    expect(await read(both, "48.00")).toEqual({ keys: ["con"], asked: ["s"] })
    expect(await read(both, "0.00")).toEqual({ keys: ["sin"], asked: ["s"] })
    expect(await read([question("libre")], "48.00")).toEqual({ keys: ["libre"], asked: [] })
  })
})
