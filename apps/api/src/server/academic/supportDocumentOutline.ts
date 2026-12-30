import type { AssistantInstructions } from "@silabos/shared/lib/assistantInstructions"
import type { Consumption } from "../ai/consumption"
import { addedUsage, costOf, NO_USAGE } from "../ai/cost"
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
export type OutlineSource = { originalId: string; title: string; indexed: boolean; stored: boolean; careerId: string | null; uploadedBy: string; pdf: StoredFile }
export type MissingOutline = { documentId: string; originalId: string }

export interface SupportDocumentOutlineStore {
  source(documentId: string): Promise<OutlineSource | null>
  saveOutline(documentId: string, originalId: string, outline: DocumentOutline): Promise<boolean>
  saveConsumption(documentId: string, source: OutlineSource, spent: Consumption): Promise<void>
  missing(): Promise<MissingOutline[]>
}

export type CardInstructions = Pick<AssistantInstructions, "ficha_datos" | "ficha_tablas" | "ficha_omitir">
type Warn = (message: string, context: Record<string, string>) => void

export type SupportDocumentOutlineDeps = {
  store: SupportDocumentOutlineStore
  reader: () => Promise<DocumentReader | null>
  instructions: () => Promise<CardInstructions>
  file: (disk: string, path: string) => Promise<Buffer>
  pageCount: (pdf: Buffer) => Promise<number>
  now: () => number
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

/** What Administration wrote, as the rest of a sentence that is already started. */
function following(start: string, written: string): string {
  const text = written.trim()
  if (text === "") return ""
  const [first = "", second = ""] = text
  const continued = second === second.toLowerCase() ? first.toLowerCase() + text.slice(first.length) : text
  return `${start} ${continued}${/[.!?:;]$/u.test(continued) ? "" : "."}`
}

const SUBJECT_EXAMPLE = ', {"dato": "Habilidades blandas: Adaptabilidad.", "pagina": 3, "asignaturas": ["Cálculo I", "Física"]}'
const BY_SUBJECT =
  "Si un dato vale solo para algunas asignaturas, agrega «asignaturas» con sus nombres como aparecen en el documento. Pasa completas las tablas por asignatura o por ciclo: un dato por cada valor distinto, con todas las asignaturas que lo comparten; los contenidos mínimos, un dato por asignatura."
const WITHOUT_SUBJECTS = "Deja fuera los datos que valen solo para algunas asignaturas y las tablas por asignatura o por ciclo."
const RULES_OF_RANGES = "Si una escala o una tabla de rangos tiene aparte una regla que decide dónde cae un valor, como un redondeo o una excepción, ponla también en «datos» y di a qué calificación se aplica."
const TABLE_EXAMPLE = '"tablas": [{"titulo": "Rúbrica de exposición oral", "desde": 8, "hasta": 9, "columnas": ["Criterio", "Básico", "Alto"], "filas": [["Claridad", "Se entiende con dificultad", "Se entiende sin esfuerzo"]]}], '
const withTables = (chosen: string, most: number): string =>
  [
    `${following("En «tablas» copia completas, con el texto del documento,", chosen)} Son como mucho ${most}.`,
    "Una tabla que sigue en otras páginas es una sola, con «desde» y «hasta». «columnas» son sus encabezados y cada fila, también la de totales, lleva una casilla por columna, en el mismo orden: si una casilla abarca varias filas, repite su texto en cada una, y si está vacía, pon \"\". Une las palabras cortadas por un salto de línea y separa con «; » los elementos de una casilla con varios.",
    "No pongas en «tablas» las que van por asignatura o por ciclo, que van en «datos», ni formatos en blanco, ejemplos ya llenados, índices o firmas. Lo que va en una tabla no lo copies otra vez en «datos».",
  ].join(" ")

const MOST_PASSES = 20

export function passesOf(total: number): Pages[] {
  const pages = Math.min(total, OUTLINE_PAGES * MOST_PASSES)
  const passes = Math.max(1, Math.ceil(pages / OUTLINE_PAGES))
  const size = Math.ceil(pages / passes)
  return Array.from({ length: passes }, (_, index) => ({ from: index * size + 1, to: Math.min(pages, (index + 1) * size) }))
}

const shareOf = (passes: number): Share => {
  const part = (total: number): number => Math.max(2, Math.floor(total / passes))
  return { facts: passes === 1 ? OUTLINE_MAX_FACTS : part(OUTLINE_LONG_FACTS), tables: part(OUTLINE_MAX_TABLES), sections: part(OUTLINE_MAX_SECTIONS) }
}

function question(pages: number, { from, to }: Pages, share: Share, whole: boolean, { ficha_datos, ficha_tablas, ficha_omitir }: CardInstructions): string {
  const tables = whole && ficha_tablas.trim() !== ""
  const outside = following("Deja fuera", ficha_omitir)
  return [
    `Arma la ficha de este documento de ${pages} páginas para otro asistente, que ayuda a los docentes a llenar el sílabo de su asignatura. Con la ficha debe poder contestar lo más común sin abrir el documento.`,
    "Responde solo con un objeto JSON, sin texto antes ni después, con esta forma:",
    `{"resumen": "de qué trata y para qué sirve, en una línea", "datos": [{"dato": "Nota mínima para aprobar: 7 sobre 10.", "pagina": 12}${whole ? SUBJECT_EXAMPLE : ""}], ${tables ? TABLE_EXAMPLE : ""}"secciones": [{"titulo": "título tal como aparece", "desde": 1, "hasta": 2, "resumen": "una línea"}]}`,
    `${following("En «datos» pon", ficha_datos)} Cada dato es corto, se entiende solo y lleva sus cifras y condiciones exactas; «pagina» es la página del archivo donde está. Los que valen para todas las asignaturas son como mucho ${share.facts}.`.trimStart(),
    RULES_OF_RANGES,
    ...(whole ? [BY_SUBJECT] : [WITHOUT_SUBJECTS]),
    ...(tables ? [withTables(ficha_tablas, share.tables)] : []),
    ...(outside === "" ? [] : [outside]),
    `Pon los capítulos y secciones en su orden, hasta ${share.sections}. «desde» y «hasta» son números de página del archivo, de 1 a ${pages}. Si una parte no tiene título, ponle uno breve con su tema.`,
    "En los resúmenes no pongas páginas. En ninguna parte pongas datos personales.",
    ...(from === 1 && to === pages ? [] : [`Esta vez pon solo los datos${tables ? ", las tablas" : ""} y las secciones que están en las páginas ${from} a ${to}; lee las demás para entenderlas, pero no las incluyas.${tables ? " Una tabla que empieza antes o sigue después va completa." : ""} El resumen sí es de todo el documento.`]),
  ].join("\n")
}

const cellOf = (value: unknown): string | null => (typeof value === "string" ? oneLine(value) : typeof value === "number" ? String(value) : value === null ? "" : null)

const fits = (table: OutlineTable): boolean => table.filas.length <= OUTLINE_TABLE_ROWS && JSON.stringify(table).length <= OUTLINE_TABLE_CHARACTERS

function tableFrom(item: Record<string, unknown>, desde: number, hasta: number): OutlineTable | null {
  const titulo = typeof item.titulo === "string" ? oneLine(item.titulo) : ""
  const columnas = (Array.isArray(item.columnas) ? item.columnas : []).map(cellOf)
  const filas = (Array.isArray(item.filas) ? item.filas : []).map((row: unknown) => (Array.isArray(row) ? row.map(cellOf) : []))
  if (titulo === "" || [...titulo].length > OUTLINE_TITLE_CHARACTERS) return null
  if (columnas.length < 2 || columnas.length > OUTLINE_TABLE_COLUMNS || filas.length === 0) return null
  if (filas.some((row) => row.length !== columnas.length) || [columnas, ...filas].flat().includes(null)) return null
  const table = { titulo, desde, hasta, columnas: columnas as string[], filas: filas as string[][] }
  return fits(table) ? table : null
}

function onlyInPdf(titulo: unknown, desde: number, hasta: number): OutlineSection {
  const name = typeof titulo === "string" ? cut(oneLine(titulo), OUTLINE_TITLE_CHARACTERS / 2) : ""
  return { titulo: name === "" ? "Tabla completa solo en el PDF" : `Tabla «${name}», completa solo en el PDF`, desde, hasta, resumen: "" }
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
  const lost: OutlineSection[] = []
  const tablas = (Array.isArray(parsed.tablas) ? parsed.tablas : []).slice(0, share.tables).flatMap((item: unknown): OutlineTable[] => {
    if (!isRecord(item) || !isWhole(item.desde) || !isWhole(item.hasta)) return []
    const { desde, hasta } = item
    if (desde < 1 || desde > to || hasta < from || hasta > pages || desde > hasta) return []
    const table = tableFrom(item, desde, hasta)
    if (table !== null) return [table]
    dropped(`${desde}-${hasta}`)
    lost.push(onlyInPdf(item.titulo, desde, hasta))
    return []
  })
  const general = new Set(datos.filter(({ asignaturas }) => asignaturas === undefined).slice(0, share.facts))
  const bySubject = new Set(datos.filter(({ asignaturas }) => asignaturas !== undefined).slice(0, OUTLINE_MAX_SUBJECT_FACTS))
  const resumen = typeof parsed.resumen === "string" ? cut(oneLine(parsed.resumen), OUTLINE_SUMMARY_CHARACTERS) : ""
  if (resumen === "" && secciones.length === 0 && datos.length === 0 && tablas.length === 0) return null
  return { resumen, datos: datos.filter((fact) => general.has(fact) || bySubject.has(fact)), tablas: tablas.sort((left, right) => left.desde - right.desde), secciones: [...secciones.sort((left, right) => left.desde - right.desde).slice(0, share.sections), ...lost] }
}

function repeatedRows(before: string[][], after: string[][]): number {
  const [first, next] = [before, after].map((rows) => rows.map((row) => JSON.stringify(row)))
  for (let size = Math.min(first.length, next.length); size > 0; size--) if (first.slice(-size).every((row, index) => row === next[index])) return size
  return 0
}

function joinedTables(pieces: DocumentOutline[], lose: (table: OutlineTable) => void): OutlineTable[] {
  let tables: OutlineTable[] = []
  for (const { tablas } of pieces) {
    const earlier = [...tables]
    for (const table of tablas) {
      const index = earlier.findLastIndex((other) => other.titulo === table.titulo && JSON.stringify(other.columnas) === JSON.stringify(table.columnas) && table.desde <= other.hasta + 1)
      const [start] = index === -1 ? [] : earlier.splice(index, 1)
      if (start === undefined) {
        tables.push(table)
        continue
      }
      const whole = { ...start, desde: Math.min(start.desde, table.desde), hasta: Math.max(start.hasta, table.hasta), filas: [...start.filas, ...table.filas.slice(repeatedRows(start.filas, table.filas))] }
      if (!fits(whole)) lose(whole)
      tables = tables.flatMap((other) => (other !== start ? [other] : fits(whole) ? [whole] : []))
    }
  }
  return tables.sort((left, right) => left.desde - right.desde)
}

function joined(pieces: DocumentOutline[], dropped: (pages: string) => void): DocumentOutline {
  const lost: OutlineSection[] = []
  const tablas = joinedTables(pieces, ({ titulo, desde, hasta }) => {
    dropped(`${desde}-${hasta}`)
    lost.push(onlyInPdf(titulo, desde, hasta))
  })
  const secciones: OutlineSection[] = []
  for (const section of [...pieces.flatMap((piece) => piece.secciones), ...lost].sort((left, right) => left.desde - right.desde)) {
    const last = secciones.at(-1)
    if (last !== undefined && last.titulo === section.titulo && section.desde <= last.hasta + 1) last.hasta = Math.max(last.hasta, section.hasta)
    else secciones.push({ ...section })
  }
  return { resumen: pieces.find(({ resumen }) => resumen !== "")?.resumen ?? "", datos: pieces.flatMap(({ datos }) => datos), tablas, secciones }
}

export async function buildSupportDocumentOutline(documentId: string, originalId: string, deps: SupportDocumentOutlineDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null || source.originalId !== originalId || source.indexed) return
  const chosen = await deps.reader()
  if (chosen === null) return
  const bill: { spent: Consumption | null } = { spent: null }
  const reader: DocumentReader = {
    read: (request, paid) =>
      chosen.read(request, (model, usage, onlyCheck) => {
        bill.spent = { use: "documento", model, times: 1, usage: addedUsage(bill.spent?.usage ?? NO_USAGE, usage), usd: (bill.spent?.usd ?? 0) + costOf(model, usage, deps.now()) }
        paid?.(model, usage, onlyCheck)
      }),
  }
  try {
    await readCard(documentId, originalId, source, reader, deps)
  } finally {
    if (bill.spent !== null) {
      await deps.store.saveConsumption(documentId, source, bill.spent).catch((error: unknown) =>
        deps.warn("No se pudo guardar lo que costó leer el documento de apoyo.", { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) }),
      )
    }
  }
}

async function readCard(documentId: string, originalId: string, source: OutlineSource, reader: DocumentReader, deps: SupportDocumentOutlineDeps): Promise<void> {
  const instructions = await deps.instructions()
  const pdf = await deps.file(source.pdf.disk, source.pdf.path)
  const pages = await deps.pageCount(pdf)
  const documents = [{ number: 1, title: source.title, fileId: source.pdf.fileId, pdf }]
  const passes = passesOf(pages)
  const share = shareOf(passes.length)
  const dropped = (at: string): void => deps.warn("Una tabla del documento de apoyo no se guardó en su ficha: es muy grande o sus filas no calzan con sus columnas.", { documento_apoyo_id: documentId, paginas: at })

  let complete = true

  const ask = async (range: Pages, whole: boolean): Promise<DocumentOutline | "cortada" | null> => {
    let paid = false
    try {
      const answer = await reader.read({ instructions: READER_INSTRUCTIONS, question: question(pages, range, share, whole, instructions), documents, seconds: OUTLINE_SECONDS, json: true, output: OUTLINE_OUTPUT }, (_model, _usage, onlyCheck) => {
        if (!onlyCheck) paid = true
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
    complete = false
    const short = await ask(range, false)
    const context = { documento_apoyo_id: documentId, paginas: `${range.from}-${range.to}` }
    if (short !== null && short !== "cortada") {
      deps.warn("Una parte de la ficha del documento de apoyo quedó sin sus datos por asignatura ni sus tablas.", context)
      return [short]
    }
    deps.warn("Una parte de la ficha del documento de apoyo no se pudo armar.", context)
    return []
  }

  const [first, ...rest] = passes
  const failures: unknown[] = []
  const settled = async (range: Pages): Promise<DocumentOutline[]> => {
    if (failures.length > 0) return []
    try {
      return await piece(range)
    } catch (error) {
      failures.push(error)
      return []
    }
  }
  const pieces = [...(await piece(first)), ...(await inBatches(rest, OUTLINE_PASSES_AT_ONCE, settled)).flat()]
  if (failures.length > 0) throw failures[0]
  if (pieces.length === 0) throw new DocumentReaderUnavailable("la IA no devolvió una ficha válida.")
  if (source.stored && !complete) throw new DocumentReaderUnavailable("la ficha nueva salió incompleta y se conserva la que ya tenía.")
  await deps.store.saveOutline(documentId, originalId, joined(pieces, dropped))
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
