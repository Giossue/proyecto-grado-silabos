import { isPhpArray, list, type PhpRecord } from "../configuration/phpValues"
import { ANSWER, toolError, toolFinish, toolOk, type ToolResult } from "./assistantShared"
import type { AiToolCall, AiToolSpec } from "./gateway"
import { cleanText, sendable, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import { curriculumView } from "./teacherCurriculum"
import { DocumentReaderUnavailable, READER_BYTES, READER_DOCUMENTS, READER_INSTRUCTIONS, type DocumentReader, type Spent } from "./documentReader"
import type { DocumentCard, DocumentFact, ListedDocument } from "./teacherDocuments"
import { WebPageRefused, WebSearchUnavailable, type Paid, type WebSearch, type WebSource } from "./webSearch"

const FIELD_CHARACTERS = 20000
const CUT = "\n[texto recortado]"
const MAX_KEYS = 20
export const MESSAGE_CHARACTERS = 12000
const OPTION_CHARACTERS = 1000
const MESSAGE_FORMAT =
  "Respuesta para el docente en Markdown, tratándolo de tú y contando lo que haces en primera persona. Como máximo, una frase corta de apertura. Si sugiere textos, un grupo por campo: el nombre del campo en negrita en su propia línea (por ejemplo **Objetivos específicos**), una línea en blanco y el texto listo para pegar. Varios elementos siempre en lista, uno por línea, empezando con «- » o «1. », nunca unidos con «;» ni con comas. Una tabla solo para datos cortos, con cuatro columnas como mucho; la que copia de un documento va con todas sus columnas. No uses cursivas. Un tema con subtemas: el tema en su línea («- **Tema**») y cada subtema en su propia línea, con dos espacios antes de «- », aunque la ayuda del campo los muestre en una sola línea. Una línea en blanco entre grupos y entre párrafos. Si una idea sale de una página de internet, cita su número entre corchetes justo después de la idea, por ejemplo «Límites laterales [2]». Nunca escribas una lista de fuentes, títulos ni direcciones de páginas: el panel las muestra. No expliques los números entre corchetes."

export type DocumentNote = { documentos: { titulo: string; archivo: string }[]; respuesta: string }

/** `sources` are the pages found or read in this turn, numbered in the order they appeared. */
export type TeacherToolSession = {
  snapshot: AssistantSnapshot
  read: Set<string>
  web?: WebSearch | null
  reader?: DocumentReader | null
  secondsLeft?: () => number
  sources: WebSource[]
  notes: DocumentNote[]
  spent?: Spent
  paidWeb?: Paid
  used?: Map<string, number>
}

/** Cada consulta cuesta: si el modelo insiste con la misma herramienta en una respuesta, se le dice que siga con lo que tiene. */
const MOST_USES = 6

function overused(session: TeacherToolSession, tool: string): ToolResult | null {
  session.used ??= new Map()
  const times = (session.used.get(tool) ?? 0) + 1
  session.used.set(tool, times)
  return times > MOST_USES ? toolError("Ya usó esta herramienta varias veces en esta respuesta. Responda con lo que ya tiene.") : null
}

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
    ...(readable.corrections.length === 0
      ? {}
      : { correcciones_pedidas: readable.corrections.map(({ part, quote, text }) => ({ ...(part === null ? {} : { parte: part }), ...(quote === null ? {} : { texto_senalado: quote }), pide: text })) }),
  }
}

const readFields: TeacherTool = {
  spec: {
    name: "leer_campos",
    description: "Muestra uno o varios campos del sílabo como los ve el docente: su ayuda, lo que lleva escrito, lo que falta con sus opciones y límites, sus tablas fila por fila, las opciones de Coordinación y las correcciones que le pidieron.",
    parameters: object({ claves: { type: "array", items: { type: "string" }, description: "Claves tal como aparecen en la lista del pedido." } }),
  },
  run(args, session) {
    const asked = items(args.claves)
    if (asked === null || asked.length === 0 || asked.length > MAX_KEYS) return toolError(`«claves» debe ser una lista de 1 a ${MAX_KEYS} claves.`)
    const wanted = [...new Set(asked)]
    const found = wanted.flatMap((key) => session.snapshot.fields.filter((readable) => readable.field.key === key))
    if (found.length === 0) return toolError("Ninguna de esas claves está disponible. Use las claves de la lista del pedido.")
    for (const readable of found) session.read.add(readable.field.id)
    return toolOk({ campos: found.map(fieldView), ...(wanted.length > found.length ? { claves_no_disponibles: wanted.length - found.length } : {}) }, found.map(({ label }) => label))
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
    return toolOk(curriculumView(curriculum, cycle === 0 ? null : cycle), cycle === 0 ? [] : [`Ciclo ${cycle}`])
  },
}

const QUERY_CHARACTERS = 200
const NO_CARD = "Este documento todavía no tiene ficha; léalo con leer_documentos."
const NOT_LISTED = "«documentos» debe ser una lista con números de documentos de la lista del pedido."

const withDocuments = (session: TeacherToolSession): boolean => session.snapshot.documents !== null && (session.reader ?? null) !== null
const documentNumbers = { type: "array", items: { type: "integer" }, description: "Números de los documentos en la lista del pedido: solo los que puedan tratar el tema." }

type AskedDocument = ListedDocument & { number: number }

function askedDocuments(value: unknown, session: TeacherToolSession): AskedDocument[] | null {
  const listed = session.snapshot.documents?.list ?? []
  const numbers = [...new Set(items(value) ?? [])]
  const found = numbers.flatMap((number): AskedDocument[] => (typeof number === "number" && Number.isInteger(number) && number >= 1 && number <= listed.length ? [{ number, ...listed[number - 1] }] : []))
  return found.length === 0 || found.length < numbers.length ? null : found
}

const QUESTION_CHARACTERS = 1000
const ANSWER_CHARACTERS = 12000
const READ_SECONDS = 90
const ANSWER_SECONDS = 30
const MIN_READ_SECONDS = 10
const NO_TIME = "No queda tiempo para leer los documentos. Responda con lo que ya tiene."
const TOO_LARGE = "Esos documentos juntos son demasiado grandes. Pida menos documentos por vez."
const TOO_MANY = `Pida hasta ${READER_DOCUMENTS} documentos por vez.`

const readDocuments: TeacherTool = {
  spec: {
    name: "leer_documentos",
    description: "Lee completos uno o varios documentos de apoyo y contesta una pregunta sobre ellos, con la página de cada dato. Ve todo: el texto, las tablas, los gráficos y las imágenes. Tarda más que la ficha: úselo cuando ella no traiga lo que necesita, y siempre antes de decir que un documento no trae algo.",
    parameters: object({
      documentos: documentNumbers,
      pregunta: { type: "string", description: "Lo que necesita saber, en una pregunta completa y sin datos de personas." },
    }),
  },
  available: withDocuments,
  async run(args, session) {
    const asked = askedDocuments(args.documentos, session)
    if (asked === null) return toolError(NOT_LISTED)
    const question = typeof args.pregunta === "string" ? cleanText(args.pregunta) : ""
    if (question === "" || [...question].length > QUESTION_CHARACTERS) return toolError(`Escriba en «pregunta» de 1 a ${QUESTION_CHARACTERS} caracteres.`)
    if (asked.length > READER_DOCUMENTS) return toolError(TOO_MANY)
    if (asked.reduce((sum, document) => sum + document.bytes, 0) > READER_BYTES) return toolError(TOO_LARGE)
    const seconds = Math.min(READ_SECONDS, (session.secondsLeft?.() ?? Infinity) - ANSWER_SECONDS)
    if (seconds < MIN_READ_SECONDS) return toolError(NO_TIME)
    const refused = overused(session, "leer_documentos")
    if (refused !== null) return refused
    const definition = session.snapshot.template.definition
    const titles = asked.map(({ title }) => sendable(title, definition))
    try {
      const documents = await Promise.all(asked.map(async (document, index) => ({ number: document.number, title: titles[index]!, ...(await session.snapshot.documents!.file(document.number)) })))
      const respuesta = sendable(cut(await session.reader!.read({ instructions: READER_INSTRUCTIONS, question, documents, seconds }, session.spent), ANSWER_CHARACTERS), definition)
      session.notes.push({ documentos: documents.map(({ title, fileId }) => ({ titulo: title, archivo: fileId })), respuesta })
      return toolOk({ documentos: documents.map((document) => ({ numero: document.number, titulo: document.title })), respuesta }, titles)
    } catch (error) {
      return toolError(`No se pudieron leer los documentos: ${error instanceof DocumentReaderUnavailable ? error.message : "no se pudo abrir el archivo."} Responda con lo que ya tiene y diga que no pudo consultarlos.`, titles)
    }
  },
}

const CARD_NOTE = "Una ficha es un resumen: no trae todo lo que dice el documento. Antes de decirle al docente que un documento no trae algo, ábralo con leer_documentos."
const OTHER_SUBJECTS = "También trae datos de otras asignaturas, que aquí no se muestran."
const NOT_THIS_SUBJECT = "Trae datos por asignatura, pero ninguno con el nombre de esta. Si hacen falta, búsquelos con leer_documentos."

const plainName = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

function cardNotice({ facts, tables, sections }: DocumentCard, own: DocumentFact[]): string | null {
  if (facts.length === 0 && tables.length === 0 && sections.length === 0) return NO_CARD
  const others = facts.some(({ subjects }) => subjects.length > 0)
  if (!others) return null
  if (own.length === 0) return NOT_THIS_SUBJECT
  return facts.some((fact) => fact.subjects.length > 0 && !own.includes(fact)) ? OTHER_SUBJECTS : null
}

const pagesOf = (from: number, to: number): string => (from === to ? `página ${from}` : `páginas ${from} a ${to}`)

const documentCards: TeacherTool = {
  spec: {
    name: "ver_fichas",
    description: "Muestra la ficha de uno o varios documentos de apoyo: de qué tratan, los datos que más se usan en un sílabo con su página, la lista de sus tablas y sus secciones. Es rápida: mírela primero. Es un resumen, así que no basta para decir que un documento no trae algo.",
    parameters: object({ documentos: documentNumbers }),
  },
  available: withDocuments,
  run(args, session) {
    const asked = askedDocuments(args.documentos, session)
    if (asked === null) return toolError(NOT_LISTED)
    const { template, subject, documents } = session.snapshot
    const safe = (text: string): string => sendable(text, template.definition)
    const name = plainName(subject.asignatura)
    return toolOk({
      fichas: asked.map(({ number, title, summary }) => {
        const card = documents!.card(number)
        const { facts, tables, sections } = card
        const own = facts.filter(({ subjects }) => subjects.some((given) => plainName(given) === name))
        const shown = facts.filter((fact) => fact.subjects.length === 0 || own.includes(fact))
        const notice = cardNotice(card, own)
        return {
          numero: number,
          titulo: safe(title),
          ...(summary === "" ? {} : { trata: safe(summary) }),
          ...(shown.length === 0 ? {} : { datos: shown.map((fact) => safe(`${own.includes(fact) ? "Para esta asignatura: " : ""}${fact.text} (página ${fact.page})`)) }),
          ...(tables.length === 0 ? {} : { tablas: tables.map(({ title: table, from, to, columns }, index) => safe(`${index + 1}. ${table} (${pagesOf(from, to)}): ${columns.join(" | ")}`)) }),
          ...(sections.length === 0 ? {} : { secciones: sections.map(({ title: section, from, to }) => safe(`${section} (${pagesOf(from, to)})`)) }),
          ...(notice === null ? {} : { aviso: notice }),
        }
      }),
      nota: CARD_NOTE,
    }, asked.map(({ title }) => safe(title)))
  },
}

const MAX_TABLES = 5
const withTables = (session: TeacherToolSession): boolean => {
  const documents = session.snapshot.documents
  return documents !== null && withDocuments(session) && documents.list.some((_, index) => documents.card(index + 1).tables.length > 0)
}

const TABLE_NOTE = "Aquí va solo la tabla, sin las reglas que la acompañan. Si un valor queda entre dos tramos, el documento puede traer la regla que lo decide, como un redondeo o una excepción: búsquela en su ficha o con leer_documentos antes de decir que no hay respuesta."

const documentTables: TeacherTool = {
  spec: {
    name: "ver_tablas",
    description: "Muestra completas una o varias tablas de un documento de apoyo, con todas sus columnas y filas: rúbricas, actividades, escalas y similares. Es rápida: úsela cuando la ficha del documento liste una tabla con lo que necesita, antes de abrirlo con leer_documentos.",
    parameters: object({
      documento: { type: "integer", description: "Número del documento en la lista del pedido." },
      tablas: { type: "array", items: { type: "integer" }, description: "Números de las tablas en la ficha de ese documento." },
    }),
  },
  available: withTables,
  run(args, session) {
    const document = askedDocuments([args.documento], session)?.[0]
    if (document === undefined) return toolError("«documento» debe ser el número de un documento de la lista del pedido.")
    const tables = session.snapshot.documents!.card(document.number).tables
    const numbers = [...new Set(items(args.tablas) ?? [])]
    const asked = numbers.flatMap((number) => (typeof number === "number" && tables[number - 1] !== undefined ? [tables[number - 1]!] : []))
    if (asked.length === 0 || asked.length < numbers.length || asked.length > MAX_TABLES) return toolError(`«tablas» debe ser una lista de 1 a ${MAX_TABLES} números de tablas de la ficha de ese documento.`)
    const safe = (text: string): string => sendable(text, session.snapshot.template.definition)
    return toolOk({
      documento: safe(document.title),
      tablas: asked.map(({ title, from, to, columns, rows }) => ({ titulo: safe(title), paginas: pagesOf(from, to), columnas: columns.map(safe), filas: rows.map((row) => row.map(safe)) })),
      nota: TABLE_NOTE,
    }, asked.map(({ title }) => safe(title)))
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
    const refused = overused(session, "buscar_en_internet")
    if (refused !== null) return refused
    try {
      const hits = await session.web!.search(query, session.paidWeb)
      return toolOk({
        resultados: hits.map((hit) => ({ n: numbered(session, hit), ...hit })),
        ...(hits.length === 0 ? { aviso: "No se encontró nada en las páginas confiables. Pruebe con otras palabras." } : {}),
      }, [query])
    } catch (error) {
      return toolError(`La búsqueda en internet no está disponible ahora: ${webProblem(error)} Responda con lo que ya tiene.`, [query])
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
    // Una dirección inventada con datos dentro podría sacar información del sílabo.
    if (/[?#]/.test(url) && !session.sources.some((source) => source.url === url)) return toolError("Lea solo páginas que salieron en la búsqueda o direcciones sin parámetros.")
    const refused = overused(session, "leer_pagina")
    if (refused !== null) return refused
    try {
      const page = await session.web!.read(url, session.paidWeb)
      return toolOk({ pagina: { n: numbered(session, { titulo: page.titulo, url: page.url, resumen: pageSummary(page.contenido) }), ...page } }, [page.titulo || siteOf(page.url)])
    } catch (error) {
      if (error instanceof WebPageRefused) return toolError(error.message, [siteOf(url)])
      return toolError(`No se pudo leer la página: ${webProblem(error)} Responda con lo que ya tiene.`, [siteOf(url)])
    }
  },
}

const webProblem = (error: unknown): string => (error instanceof WebSearchUnavailable ? error.message : "falló la conexión.")

const CUT_MESSAGE = "\n\nMi respuesta era muy larga y se cortó aquí. Pídeme lo que falta."

function fitted(message: string): string {
  if ([...message].length <= MESSAGE_CHARACTERS) return message
  const shown = cut(message, MESSAGE_CHARACTERS - CUT_MESSAGE.length)
  const line = shown.lastIndexOf("\n")
  return (line > shown.length / 2 ? shown.slice(0, line) : shown).trimEnd() + CUT_MESSAGE
}

const respond: TeacherTool = {
  spec: {
    name: ANSWER,
    description: "Termina el turno con el mensaje para el docente.",
    parameters: object({ mensaje: { type: "string", description: MESSAGE_FORMAT } }),
  },
  run(args) {
    const message = typeof args.mensaje === "string" ? cleanText(args.mensaje) : ""
    if (message === "") return toolError("El parámetro «mensaje» no puede quedar vacío.")
    return toolFinish(ANSWER, fitted(message))
  },
}

export const TEACHER_TOOLS: readonly TeacherTool[] = [readFields, readCurriculum, documentCards, documentTables, readDocuments, searchWeb, readPage, respond]

/** The tools this session offers the model, in order. */
export function teacherToolsFor(session: TeacherToolSession): TeacherTool[] {
  return TEACHER_TOOLS.filter((tool) => tool.available?.(session) ?? true)
}

export async function runTeacherTool(call: AiToolCall, session: TeacherToolSession): Promise<ToolResult> {
  const tool = teacherToolsFor(session).find((candidate) => candidate.spec.name === call.name)
  if (tool === undefined) return toolError("Esa función no existe.")
  return call.arguments === null ? toolError("Los argumentos no son un objeto JSON válido.") : tool.run(call.arguments, session)
}
