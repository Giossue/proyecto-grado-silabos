import { isPhpArray, list, type PhpRecord } from "../configuration/phpValues"
import { ANSWER, toolError, toolFinish, toolOk, type ToolResult } from "./assistantShared"
import type { AiToolCall, AiToolSpec } from "./gateway"
import { cleanText, sendable, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import { curriculumView } from "./teacherCurriculum"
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
export type TeacherToolSession = { snapshot: AssistantSnapshot; read: Set<string>; web?: WebSearch | null; sources: WebSource[] }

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

const searchDocuments: TeacherTool = {
  spec: {
    name: "buscar_en_documentos",
    description: `Busca en los documentos de apoyo que subió Coordinación para la carrera y devuelve hasta ${MAX_HITS} fragmentos con su documento y página.`,
    parameters: object({ consulta: { type: "string", description: "Palabras clave en español, por ejemplo «evaluación examen final ponderación»." } }),
  },
  async run(args, session) {
    const documents = session.snapshot.documents
    if (documents === null) return toolError("La carrera no tiene documentos de apoyo con texto.")
    const query = typeof args.consulta === "string" ? cleanText(args.consulta) : ""
    if (query === "" || [...query].length > QUERY_CHARACTERS) return toolError(`Escriba en «consulta» de 1 a ${QUERY_CHARACTERS} caracteres.`)
    const definition = session.snapshot.template.definition
    const hits = await documents.search(query)
    return toolOk({
      fragmentos: hits.map((hit) => ({ documento: sendable(hit.title, definition), pagina: hit.page, texto: sendable(hit.text, definition) })),
      ...(hits.length === 0 ? { aviso: "No se encontró nada con esas palabras. Pruebe con otras o con sinónimos." } : {}),
    })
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

export const TEACHER_TOOLS: readonly TeacherTool[] = [readFields, readCurriculum, searchDocuments, searchWeb, readPage, respond]

/** The tools this session offers the model, in order. */
export function teacherToolsFor(session: TeacherToolSession): TeacherTool[] {
  return TEACHER_TOOLS.filter((tool) => tool.available?.(session) ?? true)
}

export async function runTeacherTool(call: AiToolCall, session: TeacherToolSession): Promise<ToolResult> {
  const tool = teacherToolsFor(session).find((candidate) => candidate.spec.name === call.name)
  if (tool === undefined) return toolError("Esa función no existe.")
  return call.arguments === null ? toolError("Los argumentos no son un objeto JSON válido.") : tool.run(call.arguments, session)
}
