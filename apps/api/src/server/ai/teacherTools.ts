import { isPhpArray, list, type PhpRecord } from "../configuration/phpValues"
import { ANSWER, toolError, toolFinish, toolOk, type ToolResult } from "./assistantShared"
import type { AiToolCall, AiToolSpec } from "./gateway"
import { cleanText, sendable, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import { curriculumView } from "./teacherCurriculum"
import { DocumentReaderUnavailable, READER_BYTES, READER_INSTRUCTIONS, type DocumentReader, type Spent } from "./documentReader"
import type { DocumentFact, DocumentIndex, DocumentSection, DocumentTable, ListedDocument } from "./teacherDocuments"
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
const NO_INDEX = "Este documento todavía no tiene índice; consúltelo con leer_documento."
const NOT_LISTED = "«documentos» debe ser una lista con números de documentos de la lista del pedido."
const NOT_ONE = "«documento» debe ser el número de un documento de la lista del pedido."

const withDocuments = (session: TeacherToolSession): boolean => session.snapshot.documents !== null && (session.reader ?? null) !== null

type AskedDocument = ListedDocument & { number: number }

function askedDocuments(value: unknown, session: TeacherToolSession): AskedDocument[] | null {
  const listed = session.snapshot.documents?.list ?? []
  const numbers = [...new Set(items(value) ?? [])]
  const found = numbers.flatMap((number): AskedDocument[] => (typeof number === "number" && Number.isInteger(number) && number >= 1 && number <= listed.length ? [{ number, ...listed[number - 1] }] : []))
  return found.length === 0 || found.length < numbers.length ? null : found
}

const ONLY_IN_PDF = "solo en el PDF"
const INDEX_NOTE = `El índice nombra lo que trae cada documento. Lea las páginas que necesite con leer_documento; lo que dice «${ONLY_IN_PDF}» se lee del archivo.`
const OTHER_SUBJECTS = "También trae datos de otras asignaturas, que aquí no se muestran."
const NOT_THIS_SUBJECT = "Trae datos por asignatura, pero ninguno con el nombre de esta. Si hacen falta, búsquelos con leer_documento y abrir_pdf."

const plainName = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

function indexNotice({ facts, tables, sections }: DocumentIndex, own: DocumentFact[]): string | null {
  if (facts.length === 0 && tables.length === 0 && sections.length === 0) return NO_INDEX
  const others = facts.some(({ subjects }) => subjects.length > 0)
  if (!others) return null
  if (own.length === 0) return NOT_THIS_SUBJECT
  return facts.some((fact) => fact.subjects.length > 0 && !own.includes(fact)) ? OTHER_SUBJECTS : null
}

const pagesOf = (from: number, to: number): string => (from === to ? `página ${from}` : `páginas ${from} a ${to}`)

function ownFacts({ facts }: DocumentIndex, subject: string): { own: DocumentFact[]; shown: DocumentFact[] } {
  const name = plainName(subject)
  const own = facts.filter(({ subjects }) => subjects.some((given) => plainName(given) === name))
  return { own, shown: facts.filter((fact) => fact.subjects.length === 0 || own.includes(fact)) }
}

const factText = (fact: DocumentFact, own: DocumentFact[]): string => `${own.includes(fact) ? "Para esta asignatura: " : ""}${fact.text} (página ${fact.page})`

function sectionLine({ title, from, to, topic, summary }: DocumentSection, tables: DocumentTable[]): string {
  const kept = summary !== "" || tables.some((table) => table.from <= to && table.to >= from)
  return `${title} (${pagesOf(from, to)})${topic === "" ? "" : `: ${topic}`}${kept ? "" : ` · ${ONLY_IN_PDF}`}`
}

const documentIndexes: TeacherTool = {
  spec: {
    name: "ver_indice_documentos",
    description: "Muestra el índice de uno o varios documentos de apoyo: de qué tratan, todas sus secciones con sus páginas y de qué habla cada una, sus tablas y los datos propios de esta asignatura. Mírelo primero para saber qué páginas leer con leer_documento.",
    parameters: object({ documentos: { type: "array", items: { type: "integer" }, description: "Números de los documentos en la lista del pedido: solo los que puedan tratar el tema." } }),
  },
  available: withDocuments,
  run(args, session) {
    const asked = askedDocuments(args.documentos, session)
    if (asked === null) return toolError(NOT_LISTED)
    const { template, subject, documents } = session.snapshot
    const safe = (text: string): string => sendable(text, template.definition)
    return toolOk({
      indices: asked.map(({ number, title, topic }) => {
        const index = documents!.index(number)
        const { own, shown } = ownFacts(index, subject.asignatura)
        const notice = indexNotice(index, own)
        return {
          numero: number,
          titulo: safe(title),
          ...(topic === "" ? {} : { trata: safe(topic) }),
          ...(index.sections.length === 0 ? {} : { secciones: index.sections.map((section) => safe(sectionLine(section, index.tables))) }),
          ...(index.tables.length === 0 ? {} : { tablas: index.tables.map(({ title: table, from, to, columns }) => safe(`${table} (${pagesOf(from, to)}): ${columns.join(" | ")}`)) }),
          ...(shown.length === 0 ? {} : { datos: shown.map((fact) => safe(factText(fact, own))) }),
          ...(notice === null ? {} : { aviso: notice }),
        }
      }),
      nota: INDEX_NOTE,
    }, asked.map(({ title }) => safe(title)))
  },
}

const QUESTION_CHARACTERS = 1000
const ANSWER_CHARACTERS = 12000
const SAVED_CHARACTERS = 60000
const READ_SECONDS = 90
const ANSWER_SECONDS = 30
const MIN_READ_SECONDS = 10
const NO_TIME = "No queda tiempo para abrir el PDF. Responda con lo que ya tiene."
const TOO_LARGE = "Ese documento es demasiado grande para abrirlo completo. Responda con lo que ya tiene."
const TOO_MUCH = "Son demasiadas páginas para leerlas de una vez: pida menos."
const WRONG_PAGES = "«desde» y «hasta» deben ser páginas del documento, de menor a mayor, o 0 y 0 para todo."
const SAVED_NOTE = "Es el resumen guardado de esas páginas, no todo su texto. Antes de decirle al docente que el documento no trae algo, o si falta un detalle, llame otra vez con abrir_pdf en true. Si un valor queda entre dos tramos de una tabla, busque aquí la regla que lo decide, como un redondeo o una excepción."

const readDocument: TeacherTool = {
  spec: {
    name: "leer_documento",
    description: "Lee unas páginas de un documento de apoyo: el resumen guardado de cada sección y sus tablas completas, con la página de cada dato. Es rápido. Si esas páginas no tienen resumen, o con abrir_pdf en true, abre el PDF completo, con sus gráficos e imágenes, y contesta la pregunta: tarda más.",
    parameters: object({
      documento: { type: "integer", description: "Número del documento en la lista del pedido." },
      desde: { type: "integer", description: "Primera página, según el índice; 0 para todo el documento." },
      hasta: { type: "integer", description: "Última página, según el índice; 0 para todo el documento." },
      pregunta: { type: "string", description: "Lo que necesita saber, en una pregunta completa y sin datos de personas." },
      abrir_pdf: { type: "boolean", description: "true solo si ya leyó el resumen y no trae lo que necesita." },
    }),
  },
  available: withDocuments,
  async run(args, session) {
    const document = askedDocuments([args.documento], session)?.[0]
    if (document === undefined) return toolError(NOT_ONE)
    const question = typeof args.pregunta === "string" ? cleanText(args.pregunta) : ""
    if (question === "" || [...question].length > QUESTION_CHARACTERS) return toolError(`Escriba en «pregunta» de 1 a ${QUESTION_CHARACTERS} caracteres.`)
    const pages = askedPages(args.desde, args.hasta)
    if (pages === null) return toolError(WRONG_PAGES)
    const safe = (text: string): string => sendable(text, session.snapshot.template.definition)
    const title = safe(document.title)
    const shown = pages.whole ? title : `${title}, ${pagesOf(pages.from, pages.to)}`
    const saved = args.abrir_pdf === true ? null : savedPages(session, document.number, pages, safe)
    if (saved === null) return openPdf(session, document, pages.whole ? question : `${question}\nBusque primero en las ${pagesOf(pages.from, pages.to).replace("página ", "páginas ")} y después en el resto.`, title, shown)
    return JSON.stringify(saved).length > SAVED_CHARACTERS ? toolError(TOO_MUCH, [shown]) : toolOk({ documento: title, ...saved, nota: SAVED_NOTE }, [shown])
  },
}

type AskedPages = { from: number; to: number; whole: boolean }

function askedPages(from: unknown, to: unknown): AskedPages | null {
  if (from === 0 && to === 0) return { from: 1, to: Infinity, whole: true }
  return typeof from === "number" && typeof to === "number" && Number.isInteger(from) && Number.isInteger(to) && from >= 1 && from <= to ? { from, to, whole: false } : null
}

function savedPages(session: TeacherToolSession, number: number, { from, to }: AskedPages, safe: (text: string) => string): PhpRecord | null {
  const index = session.snapshot.documents!.index(number)
  const within = (part: { from: number; to: number }): boolean => part.from <= to && part.to >= from
  const sections = index.sections.filter(within)
  const summaries = sections.filter(({ summary }) => summary !== "")
  const tables = index.tables.filter(within)
  const { own, shown } = ownFacts(index, session.snapshot.subject.asignatura)
  const facts = shown.filter(({ page }) => page >= from && page <= to)
  if (summaries.length === 0 && tables.length === 0 && facts.length === 0) return null
  const onlyInPdf = sections.filter((section) => section.summary === "" && !tables.some((table) => table.from <= section.to && table.to >= section.from))
  return {
    ...(summaries.length === 0 ? {} : { secciones: summaries.map((section) => ({ titulo: safe(section.title), paginas: pagesOf(section.from, section.to), resumen: safe(section.summary) })) }),
    ...(tables.length === 0 ? {} : { tablas: tables.map((table) => ({ titulo: safe(table.title), paginas: pagesOf(table.from, table.to), columnas: table.columns.map(safe), filas: table.rows.map((row) => row.map(safe)) })) }),
    ...(facts.length === 0 ? {} : { datos: facts.map((fact) => safe(factText(fact, own))) }),
    ...(onlyInPdf.length === 0 ? {} : { solo_en_el_pdf: onlyInPdf.map((section) => safe(`${section.title} (${pagesOf(section.from, section.to)})`)) }),
  }
}

async function openPdf(session: TeacherToolSession, document: AskedDocument, question: string, title: string, shown: string): Promise<ToolResult> {
  if (document.bytes > READER_BYTES) return toolError(TOO_LARGE)
  const seconds = Math.min(READ_SECONDS, (session.secondsLeft?.() ?? Infinity) - ANSWER_SECONDS)
  if (seconds < MIN_READ_SECONDS) return toolError(NO_TIME)
  const refused = overused(session, "leer_documento")
  if (refused !== null) return refused
  try {
    const file = await session.snapshot.documents!.file(document.number)
    const answer = await session.reader!.read({ instructions: READER_INSTRUCTIONS, question, documents: [{ number: document.number, title, ...file }], seconds }, session.spent)
    const respuesta = sendable(cut(answer, ANSWER_CHARACTERS), session.snapshot.template.definition)
    session.notes.push({ documentos: [{ titulo: title, archivo: file.fileId }], respuesta })
    return toolOk({ documento: title, leido_del_pdf: true, respuesta }, [shown])
  } catch (error) {
    return toolError(`No se pudo leer el documento: ${error instanceof DocumentReaderUnavailable ? error.message : "no se pudo abrir el archivo."} Responda con lo que ya tiene y diga que no pudo consultarlo.`, [shown])
  }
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
    name: "buscar_en_sitios_confiables",
    description: "Busca en internet, solo en las páginas confiables que indica el pedido, y devuelve hasta 5 resultados con su número, título, dirección y resumen. Cita una idea de un resultado con su número, por ejemplo [1].",
    parameters: object({ consulta: { type: "string", description: "Palabras clave en español, por ejemplo «temas subtemas redes de computadoras sílabo»." } }),
  },
  available: withWeb,
  async run(args, session) {
    const query = typeof args.consulta === "string" ? cleanText(args.consulta) : ""
    if (query === "" || [...query].length > QUERY_CHARACTERS) return toolError(`Escriba en «consulta» de 1 a ${QUERY_CHARACTERS} caracteres.`)
    const refused = overused(session, "buscar_en_sitios_confiables")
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
    name: "leer_sitio_web",
    description: "Lee una página de las páginas confiables (por ejemplo un resultado de buscar_en_sitios_confiables) y devuelve su número, su título y su texto. Cita una idea de la página con su número, por ejemplo [1].",
    parameters: object({ url: { type: "string", description: "Dirección https completa de la página." } }),
  },
  available: withWeb,
  async run(args, session) {
    const url = typeof args.url === "string" ? args.url.trim() : ""
    if (url === "" || url.length > PAGE_URL_CHARACTERS) return toolError("Escriba en «url» la dirección https completa de la página.")
    // Una dirección inventada con datos dentro podría sacar información del sílabo.
    if (/[?#]/.test(url) && !session.sources.some((source) => source.url === url)) return toolError("Lea solo páginas que salieron en la búsqueda o direcciones sin parámetros.")
    const refused = overused(session, "leer_sitio_web")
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

export const TEACHER_TOOLS: readonly TeacherTool[] = [readFields, readCurriculum, documentIndexes, readDocument, searchWeb, readPage, respond]

/** The tools this session offers the model, in order. */
export function teacherToolsFor(session: TeacherToolSession): TeacherTool[] {
  return TEACHER_TOOLS.filter((tool) => tool.available?.(session) ?? true)
}

export async function runTeacherTool(call: AiToolCall, session: TeacherToolSession): Promise<ToolResult> {
  const tool = teacherToolsFor(session).find((candidate) => candidate.spec.name === call.name)
  if (tool === undefined) return toolError("Esa función no existe.")
  return call.arguments === null ? toolError("Los argumentos no son un objeto JSON válido.") : tool.run(call.arguments, session)
}
