import { DocumentReaderCut, DocumentReaderUnavailable, READER_INSTRUCTIONS, type DocumentReader } from "../ai/documentReader"
import { isRecord } from "../configuration/phpValues"
import { inBatches } from "../shared/batches"

export const OUTLINE_MAX_SECTIONS = 80
export const OUTLINE_TITLE_CHARACTERS = 150
export const OUTLINE_SUMMARY_CHARACTERS = 300
export const OUTLINE_MAX_FACTS = 40
export const OUTLINE_MAX_SUBJECT_FACTS = 200
export const OUTLINE_FACT_CHARACTERS = 600
export const OUTLINE_LONG_FACTS = 60
export const OUTLINE_MAX_TABLES = 30
export const OUTLINE_TABLE_COLUMNS = 12
export const OUTLINE_TABLE_ROWS = 100
export const OUTLINE_TABLE_CHARACTERS = 20_000
export const OUTLINE_PAGES = 40
export const OUTLINE_LEAST_PAGES = 8
export const OUTLINE_PASSES_AT_ONCE = 3
export const OUTLINE_OUTPUT = 64_000
export const OUTLINE_SECONDS = 420

export type OutlineSection = { titulo: string; desde: number; hasta: number; resumen: string }
export type OutlineFact = { dato: string; pagina: number; asignaturas?: string[] }
export type OutlineTable = { titulo: string; desde: number; hasta: number; columnas: string[]; filas: string[][] }
export type DocumentOutline = { resumen: string; datos: OutlineFact[]; tablas: OutlineTable[]; secciones: OutlineSection[] }

export type StoredFile = { fileId: string; disk: string; path: string }
export type OutlineSource = { originalId: string; title: string; indexed: boolean; pdf: StoredFile }
export type MissingOutline = { documentId: string; originalId: string }

export interface SupportDocumentOutlineStore {
  source(documentId: string): Promise<OutlineSource | null>
  saveOutline(documentId: string, originalId: string, outline: DocumentOutline): Promise<boolean>
  missing(): Promise<MissingOutline[]>
}

type Warn = (message: string, context: Record<string, string>) => void

export type SupportDocumentOutlineDeps = {
  store: SupportDocumentOutlineStore
  reader: () => Promise<DocumentReader | null>
  file: (disk: string, path: string) => Promise<Buffer>
  pageCount: (pdf: Buffer) => Promise<number>
  warn: Warn
}

export type OutlineBackfillDeps = {
  store: Pick<SupportDocumentOutlineStore, "missing">
  reader: () => Promise<DocumentReader | null>
  dispatch: (documentId: string, originalId: string) => Promise<unknown>
  warn: Warn
}

export type OutlineBackfill = { available: boolean; pending: number; dispatched: number; failed: number }

type Pages = { from: number; to: number }
type Share = { facts: number; tables: number; sections: number }

const oneLine = (text: string): string => text.replace(/\s+/gu, " ").trim()
const cut = (text: string, limit: number): string => [...text].slice(0, limit).join("").trim()
const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

const SUBJECT_EXAMPLE = ', {"dato": "Habilidades blandas: Adaptabilidad.", "pagina": 3, "asignaturas": ["Cálculo I", "Física"]}'
const BY_SUBJECT =
  "Si un dato vale solo para algunas asignaturas, agrega «asignaturas» con sus nombres como aparecen en el documento. Pasa completas las tablas por asignatura o por ciclo: un dato por cada valor distinto, con todas las asignaturas que lo comparten; los contenidos mínimos, un dato por asignatura."
const WITHOUT_SUBJECTS = "Deja fuera los datos que valen solo para algunas asignaturas y las tablas por asignatura o por ciclo."
const TABLE_EXAMPLE = '"tablas": [{"titulo": "Rúbrica de exposición oral", "desde": 8, "hasta": 9, "columnas": ["Criterio", "Básico", "Alto"], "filas": [["Claridad", "Se entiende con dificultad", "Se entiende sin esfuerzo"]]}], '
const withTables = (most: number): string =>
  [
    `En «tablas» copia completas, con el texto del documento, las tablas que un docente puede necesitar tal cual y que no caben en una frase: rúbricas con sus niveles, actividades por habilidad, escalas, ponderaciones o bibliografía con varias columnas. Son como mucho ${most}.`,
    "Una tabla que sigue en otras páginas es una sola, con «desde» y «hasta». «columnas» son sus encabezados y cada fila lleva una casilla por columna, en el mismo orden: si una casilla abarca varias filas, repite su texto en cada una, y si está vacía, pon \"\". Une las palabras cortadas por un salto de línea y separa con «; » los elementos de una casilla con varios.",
    "No pongas en «tablas» las que van por asignatura o por ciclo, que van en «datos», ni formatos en blanco, ejemplos ya llenados, índices o firmas. Lo que va en una tabla no lo copies otra vez en «datos».",
  ].join(" ")

export function passesOf(pages: number): Pages[] {
  const passes = Math.max(1, Math.ceil(pages / OUTLINE_PAGES))
  const size = Math.ceil(pages / passes)
  return Array.from({ length: passes }, (_, index) => ({ from: index * size + 1, to: Math.min(pages, (index + 1) * size) }))
}

const shareOf = (passes: number): Share => {
  const part = (total: number): number => Math.max(2, Math.floor(total / passes))
  return { facts: passes === 1 ? OUTLINE_MAX_FACTS : part(OUTLINE_LONG_FACTS), tables: part(OUTLINE_MAX_TABLES), sections: part(OUTLINE_MAX_SECTIONS) }
}

function question(pages: number, { from, to }: Pages, share: Share, whole: boolean): string {
  return [
    `Arma la ficha de este documento de ${pages} páginas para otro asistente, que ayuda a los docentes a llenar el sílabo de su asignatura. Con la ficha debe poder contestar lo más común sin abrir el documento.`,
    "Responde solo con un objeto JSON, sin texto antes ni después, con esta forma:",
    `{"resumen": "de qué trata y para qué sirve, en una línea", "datos": [{"dato": "Nota mínima para aprobar: 7 sobre 10.", "pagina": 12}${whole ? SUBJECT_EXAMPLE : ""}], ${whole ? TABLE_EXAMPLE : ""}"secciones": [{"titulo": "título tal como aparece", "desde": 1, "hasta": 2, "resumen": "una línea"}]}`,
    `En «datos» pon lo que un docente escribe o consulta al llenar su sílabo: componentes, porcentajes y notas de evaluación, nota mínima, asistencia, normas de conducta, habilidades, metodologías, técnicas, recursos, perfil y resultados de egreso, contenidos mínimos, bibliografía y requisitos del sílabo. Cada dato es corto, se entiende solo y lleva sus cifras y condiciones exactas; «pagina» es la página del archivo donde está. Los que valen para todas las asignaturas son como mucho ${share.facts}.`,
    ...(whole ? [BY_SUBJECT, withTables(share.tables)] : [WITHOUT_SUBJECTS]),
    "Deja fuera lo que no sirve para un sílabo: aprobaciones, resoluciones, matrículas, retiros, actas, trámites, convenios, presupuesto, infraestructura, historia y definiciones generales.",
    `Pon los capítulos y secciones en su orden, hasta ${share.sections}. «desde» y «hasta» son números de página del archivo, de 1 a ${pages}. Si una parte no tiene título, ponle uno breve con su tema.`,
    "En los resúmenes no pongas páginas. En ninguna parte pongas datos personales.",
    ...(from === 1 && to === pages ? [] : [`Esta vez pon solo los datos, las tablas y las secciones que están en las páginas ${from} a ${to}; lee las demás para entenderlas, pero no las incluyas. El resumen sí es de todo el documento.`]),
  ].join("\n")
}

const cellOf = (value: unknown): string | null => (typeof value === "string" ? oneLine(value) : typeof value === "number" ? String(value) : value === null ? "" : null)

function tableFrom(item: Record<string, unknown>, desde: number, hasta: number): OutlineTable | null {
  const titulo = typeof item.titulo === "string" ? oneLine(item.titulo) : ""
  const columnas = (Array.isArray(item.columnas) ? item.columnas : []).map(cellOf)
  const filas = (Array.isArray(item.filas) ? item.filas : []).map((row: unknown) => (Array.isArray(row) ? row.map(cellOf) : []))
  if (titulo === "" || [...titulo].length > OUTLINE_TITLE_CHARACTERS) return null
  if (columnas.length < 2 || columnas.length > OUTLINE_TABLE_COLUMNS || filas.length === 0 || filas.length > OUTLINE_TABLE_ROWS) return null
  if (filas.some((row) => row.length !== columnas.length) || [columnas, ...filas].flat().includes(null)) return null
  const table = { titulo, desde, hasta, columnas: columnas as string[], filas: filas as string[][] }
  return JSON.stringify(table).length > OUTLINE_TABLE_CHARACTERS ? null : table
}

function outlineFrom(answer: string, pages: number, { from, to }: Pages, share: Share, dropped: (pages: string) => void): DocumentOutline | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1))
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  const isPage = (value: unknown): value is number => isWhole(value) && value >= from && value <= to
  const secciones = (Array.isArray(parsed.secciones) ? parsed.secciones : []).flatMap((item: unknown): OutlineSection[] => {
    if (!isRecord(item) || typeof item.titulo !== "string" || typeof item.resumen !== "string") return []
    const { desde, hasta } = item
    const titulo = oneLine(item.titulo)
    if (titulo === "" || [...titulo].length > OUTLINE_TITLE_CHARACTERS) return []
    if (!isPage(desde) || !isWhole(hasta) || hasta > pages || desde > hasta) return []
    return [{ titulo, desde, hasta, resumen: cut(oneLine(item.resumen), OUTLINE_SUMMARY_CHARACTERS) }]
  })
  const datos = (Array.isArray(parsed.datos) ? parsed.datos : []).flatMap((item: unknown): OutlineFact[] => {
    if (!isRecord(item) || typeof item.dato !== "string" || !isPage(item.pagina)) return []
    const dato = cut(oneLine(item.dato), OUTLINE_FACT_CHARACTERS)
    const asignaturas = (Array.isArray(item.asignaturas) ? item.asignaturas : []).flatMap((name: unknown) => (typeof name === "string" && name.trim() !== "" ? [cut(oneLine(name), OUTLINE_TITLE_CHARACTERS)] : []))
    return dato === "" ? [] : [{ dato, pagina: item.pagina, ...(asignaturas.length === 0 ? {} : { asignaturas }) }]
  })
  const tablas = (Array.isArray(parsed.tablas) ? parsed.tablas : []).slice(0, share.tables).flatMap((item: unknown): OutlineTable[] => {
    if (!isRecord(item) || !isPage(item.desde) || !isWhole(item.hasta) || item.hasta > pages || item.desde > item.hasta) return []
    const table = tableFrom(item, item.desde, item.hasta)
    if (table === null) dropped(`${item.desde}-${item.hasta}`)
    return table === null ? [] : [table]
  })
  const general = new Set(datos.filter(({ asignaturas }) => asignaturas === undefined).slice(0, share.facts))
  const bySubject = new Set(datos.filter(({ asignaturas }) => asignaturas !== undefined).slice(0, OUTLINE_MAX_SUBJECT_FACTS))
  const resumen = typeof parsed.resumen === "string" ? cut(oneLine(parsed.resumen), OUTLINE_SUMMARY_CHARACTERS) : ""
  if (resumen === "" && secciones.length === 0 && datos.length === 0 && tablas.length === 0) return null
  return { resumen, datos: datos.filter((fact) => general.has(fact) || bySubject.has(fact)), tablas: tablas.sort((left, right) => left.desde - right.desde), secciones: secciones.sort((left, right) => left.desde - right.desde).slice(0, share.sections) }
}

function joined(pieces: DocumentOutline[]): DocumentOutline {
  const secciones: OutlineSection[] = []
  for (const section of pieces.flatMap((piece) => piece.secciones).sort((left, right) => left.desde - right.desde)) {
    const last = secciones.at(-1)
    if (last !== undefined && last.titulo === section.titulo && section.desde <= last.hasta + 1) last.hasta = Math.max(last.hasta, section.hasta)
    else secciones.push({ ...section })
  }
  const tablas: OutlineTable[] = []
  for (const table of pieces.flatMap((piece) => piece.tablas).sort((left, right) => left.desde - right.desde)) {
    const start = tablas.find((other) => other.titulo === table.titulo && String(other.columnas) === String(table.columnas) && table.desde <= other.hasta + 1)
    if (start === undefined) {
      tablas.push({ ...table })
      continue
    }
    const known = new Set(start.filas.map(String))
    start.filas = [...start.filas, ...table.filas.filter((row) => !known.has(String(row)))]
    start.hasta = Math.max(start.hasta, table.hasta)
  }
  return { resumen: pieces.find(({ resumen }) => resumen !== "")?.resumen ?? "", datos: pieces.flatMap(({ datos }) => datos), tablas, secciones }
}

export async function buildSupportDocumentOutline(documentId: string, originalId: string, deps: SupportDocumentOutlineDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null || source.originalId !== originalId || source.indexed) return
  const reader = await deps.reader()
  if (reader === null) return
  const pdf = await deps.file(source.pdf.disk, source.pdf.path)
  const pages = await deps.pageCount(pdf)
  const documents = [{ number: 1, title: source.title, fileId: source.pdf.fileId, pdf }]
  const passes = passesOf(pages)
  const share = shareOf(passes.length)
  const dropped = (at: string): void => deps.warn("Una tabla del documento de apoyo no se guardó en su ficha: es muy grande o sus filas no calzan con sus columnas.", { documento_apoyo_id: documentId, paginas: at })

  const ask = async (range: Pages, whole: boolean): Promise<DocumentOutline | "cortada" | null> => {
    let paid = false
    try {
      const answer = await reader.read({ instructions: READER_INSTRUCTIONS, question: question(pages, range, share, whole), documents, seconds: OUTLINE_SECONDS, json: true, output: OUTLINE_OUTPUT }, () => {
        paid = true
      })
      return outlineFrom(answer, pages, range, share, dropped)
    } catch (error) {
      if (error instanceof DocumentReaderCut) return "cortada"
      if (error instanceof DocumentReaderUnavailable && paid) return null
      throw error
    }
  }
  const piece = async (range: Pages, divisible = true): Promise<DocumentOutline[]> => {
    const whole = await ask(range, true)
    if (whole !== null && whole !== "cortada") return [whole]
    if (whole === "cortada" && divisible && range.to - range.from + 1 > OUTLINE_LEAST_PAGES) {
      const middle = Math.floor((range.from + range.to) / 2)
      return [...(await piece({ from: range.from, to: middle }, false)), ...(await piece({ from: middle + 1, to: range.to }, false))]
    }
    const short = await ask(range, false)
    if (short !== null && short !== "cortada") return [short]
    deps.warn("Una parte de la ficha del documento de apoyo no se pudo armar.", { documento_apoyo_id: documentId, paginas: `${range.from}-${range.to}` })
    return []
  }

  const [first, ...rest] = passes
  const pieces = [...(await piece(first)), ...(await inBatches(rest, OUTLINE_PASSES_AT_ONCE, (range) => piece(range))).flat()]
  if (pieces.length === 0) throw new DocumentReaderUnavailable("la IA no devolvió una ficha válida.")
  await deps.store.saveOutline(documentId, originalId, joined(pieces))
}

export async function queueMissingOutlines(deps: OutlineBackfillDeps): Promise<OutlineBackfill> {
  const missing = await deps.store.missing()
  if ((await deps.reader()) === null) return { available: false, pending: missing.length, dispatched: 0, failed: 0 }
  let dispatched = 0
  for (const document of missing) {
    try {
      await deps.dispatch(document.documentId, document.originalId)
      dispatched++
    } catch (error) {
      deps.warn("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: document.documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { available: true, pending: missing.length, dispatched, failed: missing.length - dispatched }
}
