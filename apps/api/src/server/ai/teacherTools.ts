import { isPhpArray, list, type PhpRecord } from "../configuration/phpValues"
import { ANSWER, toolError, toolFinish, toolOk, type ToolResult } from "./assistantShared"
import type { AiToolCall, AiToolSpec } from "./gateway"
import { cleanText, sendable, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import { curriculumView } from "./teacherCurriculum"
import { DocumentReaderUnavailable, READ_SECONDS, READER_CHARACTERS, type DocumentReader, type WholeDocument } from "./documentReader"
import { MAX_HITS } from "./teacherDocuments"
import { WebPageRefused, WebSearchUnavailable, type WebSearch, type WebSource } from "./webSearch"

const FIELD_CHARACTERS = 20000
const CUT = "\n[texto recortado]"
const MAX_KEYS = 20
export const MESSAGE_CHARACTERS = 12000
const OPTION_CHARACTERS = 1000
const MESSAGE_FORMAT =
  "Respuesta para el docente en Markdown sencillo. Como máximo, una frase corta de apertura. Si sugiere textos, un grupo por campo: el nombre del campo en negrita en su propia línea (por ejemplo **Objetivos específicos**), una línea en blanco y el texto listo para pegar. Varios elementos siempre en lista, uno por línea, empezando con «- » o «1. », nunca unidos con «;» ni con comas. No uses cursivas. Un tema con subtemas: el tema en su línea («- **Tema**») y cada subtema en su propia línea, con dos espacios antes de «- », aunque la ayuda del campo los muestre en una sola línea. Una línea en blanco entre grupos y entre párrafos. Si una idea sale de una página de internet, cita su número entre corchetes justo después de la idea, por ejemplo «Límites laterales [2]». Nunca escribas una lista de fuentes, títulos ni direcciones de páginas: el panel las muestra. No expliques los números entre corchetes."

/** `sources` are the pages found or read in this turn, numbered in the order they appeared. */
export type TeacherToolSession = { snapshot: AssistantSnapshot; read: Set<string>; web?: WebSearch | null; reader?: DocumentReader | null; secondsLeft?: () => number; sources: WebSource[] }

/** `available` hides a tool from the model (and refuses its calls) when the session lacks what it needs. */
export type TeacherTool = { spec: AiToolSpec; available?: (session: TeacherToolSession) => boolean; run(args: PhpRecord, session: TeacherToolSession): ToolResult | Promise<ToolResult> }

const object = (properties: PhpRecord) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false })
const items = (value: unknown): unknown[] | null => (isPhpArray(value) && Object.keys(value).every((key, index) => key === String(index)) ? list(value) : null)
const cut = (text: string, limit: number): string => [...text].slice(0, limit).join("")
const tooLong = (readable: ReadableField): boolean => [...readable.text].length > FIELD_CHARACTERS

function fieldView(readable: ReadableField): PhpRecord {
  return {
    clave: readable.field.key,
    seccion: readable.sectionTitle,
    nombre: readable.label,
    ...(readable.help === null ? {} : { ayuda: readable.help }),
    contenido: tooLong(readable) ? cut(readable.text, FIELD_CHARACTERS) + CUT : readable.text,
    ...(readable.rules.length === 0 ? {} : { reglas: readable.rules }),
    ...(readable.options.length === 0
      ? {}
      : { opciones_coordinacion: readable.options.map((found) => ({ para: found.label, opciones: found.options.map((option) => cut(option, OPTION_CHARACTERS)) })) }),
  }
}

const readFields: TeacherTool = {
  spec: {
    name: "leer_campos",
    description: "Muestra uno o varios campos del sílabo como los ve el docente: su ayuda, lo que lleva escrito, lo que falta con sus opciones y límites, sus tablas fila por fila y las opciones de Coordinación.",
    parameters: object({ claves: { type: "array", items: { type: "string" }, description: "Claves tal como aparecen en la lista del pedido." } }),
  },
  run(args, session) {
    const asked = items(args.claves)
    if (asked === null || asked.length === 0 || asked.length > MAX_KEYS) return toolError(`«claves» debe ser una lista de 1 a ${MAX_KEYS} claves.`)
    const wanted = [...new Set(asked)]
    const found = wanted.flatMap((key) => session.snapshot.fields.filter((readable) => readable.field.key === key))
    if (found.length === 0) return toolError("Ninguna de esas claves está disponible. Use las claves de la lista del pedido.")
    for (const readable of found) session.read.add(readable.field.id)
    return toolOk({ campos: found.map(fieldView), ...(wanted.length > found.length ? { claves_no_disponibles: wanted.length - found.length } : {}) })
  },
}

const readCurriculum: TeacherTool = {
  spec: {
    name: "leer_malla",
    description: "Muestra la malla de la carrera de esta asignatura: asignaturas por ciclo con código, créditos, horas, prerrequisitos y de cuáles es prerrequisito.",
    parameters: object({ ciclo: { type: "integer", description: "Ciclo que quiere ver; 0 para toda la malla." } }),
  },
  run(args, session) {
    const curriculum = session.snapshot.curriculum
    if (curriculum === null) return toolError("La malla de esta asignatura no está disponible.")
    const cycle = args.ciclo ?? 0
    if (typeof cycle !== "number" || !Number.isInteger(cycle) || cycle < 0 || cycle > curriculum.cycles) return toolError(`«ciclo» debe ser un número entero de 0 a ${curriculum.cycles}.`)
    return toolOk(curriculumView(curriculum, cycle === 0 ? null : cycle))
  },
}

const QUERY_CHARACTERS = 200
const READ_CHARACTERS = 20000
const MAX_PAGES = 10
const NO_OUTLINE = "Este documento no tiene índice; lea sus páginas con leer_paginas_documento o busque con buscar_en_documentos."

/** Keeps the parts in order until their texts add up to READ_CHARACTERS: the one that passes it is cut and ends with CUT, and the rest are left out. */
function withinReadLimit<T extends { text: string }>(parts: T[]): T[] {
  const kept: T[] = []
  let left = READ_CHARACTERS
  for (const part of parts) {
    const size = [...part.text].length
    if (size > left) return [...kept, { ...part, text: cut(part.text, left) + CUT }]
    kept.push(part)
    left -= size
  }
  return kept
}

const withDocuments = (session: TeacherToolSession): boolean => session.snapshot.documents !== null
const documentNumber = { type: "integer", description: "Número del documento en la lista del pedido." }

/** The document the model names by its number in the list of the request, or null. */
function listedDocument(value: unknown, session: TeacherToolSession): { number: number; title: string; pages: number } | null {
  const listed = session.snapshot.documents?.list ?? []
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > listed.length) return null
  return { number: value, ...listed[value - 1] }
}

const QUESTION_CHARACTERS = 1000
const ANSWER_SECONDS = 30
const MIN_READ_SECONDS = 10
const NO_TIME = "No queda tiempo para leer los documentos completos. Responda con lo que ya tiene o use buscar_en_documentos."
const TOO_MUCH_TEXT = "Esos documentos juntos son demasiado largos. Pida menos documentos o use ver_indice_documento y leer_paginas_documento."

const readWholeDocuments: TeacherTool = {
  spec: {
    name: "leer_documentos",
    description: "Lee completos uno o varios documentos de apoyo y contesta una pregunta sobre ellos, con la página de cada dato. Ve todo el texto, también las tablas y lo que está repartido en varias partes: es la mejor forma de saber qué dicen, contar, listar o comparar.",
    parameters: object({
      documentos: { type: "array", items: { type: "integer" }, description: "Números de los documentos en la lista del pedido: los que puedan tratar el tema." },
      pregunta: { type: "string", description: "Lo que necesita saber, en una pregunta completa y sin datos de personas." },
    }),
  },
  available: (session) => withDocuments(session) && (session.reader ?? null) !== null,
  async run(args, session) {
    const asked = items(args.documentos)
    const chosen = [...new Set(asked ?? [])].map((number) => listedDocument(number, session))
    if (chosen.length === 0 || chosen.includes(null)) return toolError("«documentos» debe ser una lista con números de documentos de la lista del pedido.")
    const question = typeof args.pregunta === "string" ? cleanText(args.pregunta) : ""
    if (question === "" || [...question].length > QUESTION_CHARACTERS) return toolError(`Escriba en «pregunta» de 1 a ${QUESTION_CHARACTERS} caracteres.`)
    const definition = session.snapshot.template.definition
    const documents: WholeDocument[] = []
    let size = 0
    for (const document of chosen) {
      if (document === null) continue
      const pages = (await session.snapshot.documents!.pages(document.number, 1, document.pages)).map((page) => ({ page: page.page, text: sendable(page.text, definition) }))
      size += pages.reduce((sum, page) => sum + page.text.length, 0)
      if (size > READER_CHARACTERS) return toolError(TOO_MUCH_TEXT)
      documents.push({ number: document.number, title: sendable(document.title, definition), pages })
    }
    const seconds = Math.min(READ_SECONDS, (session.secondsLeft?.() ?? Infinity) - ANSWER_SECONDS)
    if (seconds < MIN_READ_SECONDS) return toolError(NO_TIME)
    try {
      const answer = await session.reader!.read(question, documents, seconds)
      return toolOk({ documentos: documents.map((document) => ({ numero: document.number, titulo: document.title })), respuesta: sendable(answer, definition) })
    } catch (error) {
      if (!(error instanceof DocumentReaderUnavailable)) throw error
      return toolError(`No se pudieron leer los documentos completos: ${error.message} Use buscar_en_documentos o leer_paginas_documento.`)
    }
  },
}

const searchDocuments: TeacherTool = {
  spec: {
    name: "buscar_en_documentos",
    description: `Busca por palabras en los documentos de apoyo que subió Coordinación para la carrera y devuelve hasta ${MAX_HITS} fragmentos, primero los que reúnen más de las palabras buscadas, cada uno con el número y el título de su documento, su sección y su página. Ponga las palabras que puede usar el documento, con sus sinónimos. Use solo lo que de verdad contesta y, si nada lo hace, busque con otras palabras o dígalo.`,
    parameters: object({ consulta: { type: "string", description: "Palabras que busca, en español, por ejemplo «porcentaje mínimo asistencia inasistencia faltas justificación»." } }),
  },
  async run(args, session) {
    const documents = session.snapshot.documents
    if (documents === null) return toolError("La carrera no tiene documentos de apoyo con texto.")
    const query = typeof args.consulta === "string" ? cleanText(args.consulta) : ""
    if (query === "" || [...query].length > QUERY_CHARACTERS) return toolError(`Escriba en «consulta» de 1 a ${QUERY_CHARACTERS} caracteres.`)
    const definition = session.snapshot.template.definition
    const hits = withinReadLimit((await documents.search(query)).map((hit) => ({ ...hit, text: sendable(hit.text, definition) })))
    return toolOk({
      fragmentos: hits.map((hit) => ({ numero: hit.number, documento: sendable(hit.title, definition), ...(hit.section === "" ? {} : { seccion: sendable(hit.section, definition) }), pagina: hit.page, texto: hit.text })),
      ...(hits.length === 0 ? { aviso: "No se encontró nada con esas palabras. Pruebe con otras o con sinónimos." } : {}),
    })
  },
}

const documentOutline: TeacherTool = {
  spec: {
    name: "ver_indice_documento",
    description: "Muestra el índice de un documento de apoyo: su título, cuántas páginas tiene y sus capítulos y secciones, cada uno con sus páginas y un resumen de una línea.",
    parameters: object({ documento: documentNumber }),
  },
  available: withDocuments,
  async run(args, session) {
    const document = listedDocument(args.documento, session)
    if (document === null) return toolError("No hay un documento con ese número.")
    const definition = session.snapshot.template.definition
    const sections = await session.snapshot.documents!.outline(document.number)
    return toolOk({
      documento: sendable(document.title, definition),
      paginas: document.pages,
      secciones: sections.map((section) => ({ titulo: sendable(section.title, definition), desde: section.from, hasta: section.to, resumen: sendable(section.summary, definition) })),
      ...(sections.length === 0 ? { aviso: NO_OUTLINE } : {}),
    })
  },
}

const readDocumentPages: TeacherTool = {
  spec: {
    name: "leer_paginas_documento",
    description: `Lee completas las páginas de un documento de apoyo, de «desde» a «hasta», hasta ${MAX_PAGES} por vez.`,
    parameters: object({
      documento: documentNumber,
      desde: { type: "integer", description: "Primera página que quiere leer." },
      hasta: { type: "integer", description: "Última página que quiere leer." },
    }),
  },
  available: withDocuments,
  async run(args, session) {
    const document = listedDocument(args.documento, session)
    if (document === null) return toolError("No hay un documento con ese número.")
    const { desde: from, hasta: to } = args
    if (typeof from !== "number" || typeof to !== "number" || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > document.pages || from > to || to - from >= MAX_PAGES) {
      return toolError(`Pida de 1 a ${MAX_PAGES} páginas, entre la 1 y la ${document.pages}.`)
    }
    const definition = session.snapshot.template.definition
    const found = new Map((await session.snapshot.documents!.pages(document.number, from, to)).map((page) => [page.page, page.text]))
    const pages = Array.from({ length: to - from + 1 }, (_, index) => from + index).map((page) => ({ page, text: sendable(found.get(page) ?? "", definition) }))
    return toolOk({ documento: sendable(document.title, definition), paginas: withinReadLimit(pages).map((page) => ({ pagina: page.page, texto: page.text })) })
  },
}

const withWeb = (session: TeacherToolSession): boolean => (session.web ?? null) !== null
const PAGE_URL_CHARACTERS = 2000
const PAGE_SUMMARY_CHARACTERS = 300

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}

const pageSummary = (content: string): string => cut(content.replace(/\s+/gu, " ").trim(), PAGE_SUMMARY_CHARACTERS).trim()

/** The number of a page in this turn: the one it already has, or the next one. */
function numbered(session: TeacherToolSession, page: Pick<WebSource, "titulo" | "url" | "resumen">): number {
  const known = session.sources.find((source) => source.url === page.url)
  if (known !== undefined) return known.n
  const n = session.sources.length + 1
  session.sources.push({ n, titulo: page.titulo, url: page.url, sitio: siteOf(page.url), resumen: page.resumen })
  return n
}

const searchWeb: TeacherTool = {
  spec: {
    name: "buscar_en_internet",
    description: "Busca en internet, solo en las páginas confiables que indica el pedido, y devuelve hasta 5 resultados con su número, título, dirección y resumen. Cita una idea de un resultado con su número, por ejemplo [1].",
    parameters: object({ consulta: { type: "string", description: "Palabras clave en español, por ejemplo «temas subtemas redes de computadoras sílabo»." } }),
  },
  available: withWeb,
  async run(args, session) {
    const query = typeof args.consulta === "string" ? cleanText(args.consulta) : ""
    if (query === "" || [...query].length > QUERY_CHARACTERS) return toolError(`Escriba en «consulta» de 1 a ${QUERY_CHARACTERS} caracteres.`)
    try {
      const hits = await session.web!.search(query)
      return toolOk({
        resultados: hits.map((hit) => ({ n: numbered(session, hit), ...hit })),
        ...(hits.length === 0 ? { aviso: "No se encontró nada en las páginas confiables. Pruebe con otras palabras." } : {}),
      })
    } catch (error) {
      return toolError(`La búsqueda en internet no está disponible ahora: ${webProblem(error)} Responda con lo que ya tiene.`)
    }
  },
}

const readPage: TeacherTool = {
  spec: {
    name: "leer_pagina",
    description: "Lee una página de las páginas confiables (por ejemplo un resultado de buscar_en_internet) y devuelve su número, su título y su texto. Cita una idea de la página con su número, por ejemplo [1].",
    parameters: object({ url: { type: "string", description: "Dirección https completa de la página." } }),
  },
  available: withWeb,
  async run(args, session) {
    const url = typeof args.url === "string" ? args.url.trim() : ""
    if (url === "" || url.length > PAGE_URL_CHARACTERS) return toolError("Escriba en «url» la dirección https completa de la página.")
    try {
      const page = await session.web!.read(url)
      return toolOk({ pagina: { n: numbered(session, { titulo: page.titulo, url: page.url, resumen: pageSummary(page.contenido) }), ...page } })
    } catch (error) {
      if (error instanceof WebPageRefused) return toolError(error.message)
      return toolError(`No se pudo leer la página: ${webProblem(error)} Responda con lo que ya tiene.`)
    }
  },
}

const webProblem = (error: unknown): string => (error instanceof WebSearchUnavailable ? error.message : "falló la conexión.")

const respond: TeacherTool = {
  spec: {
    name: ANSWER,
    description: "Termina el turno con el mensaje para el docente.",
    parameters: object({ mensaje: { type: "string", description: MESSAGE_FORMAT } }),
  },
  run(args) {
    const message = typeof args.mensaje === "string" ? cleanText(args.mensaje) : ""
    if (message === "") return toolError("El parámetro «mensaje» no puede quedar vacío.")
    return toolFinish(ANSWER, cut(message, MESSAGE_CHARACTERS))
  },
}

export const TEACHER_TOOLS: readonly TeacherTool[] = [readFields, readCurriculum, readWholeDocuments, searchDocuments, documentOutline, readDocumentPages, searchWeb, readPage, respond]

/** The tools this session offers the model, in order. */
export function teacherToolsFor(session: TeacherToolSession): TeacherTool[] {
  return TEACHER_TOOLS.filter((tool) => tool.available?.(session) ?? true)
}

export async function runTeacherTool(call: AiToolCall, session: TeacherToolSession): Promise<ToolResult> {
  const tool = teacherToolsFor(session).find((candidate) => candidate.spec.name === call.name)
  if (tool === undefined) return toolError("Esa función no existe.")
  return call.arguments === null ? toolError("Los argumentos no son un objeto JSON válido.") : tool.run(call.arguments, session)
}
