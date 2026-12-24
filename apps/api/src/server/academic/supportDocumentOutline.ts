import { costOf, roundedCost } from "../ai/cost"
import { DocumentReaderUnavailable, READER_INSTRUCTIONS, type DocumentReader } from "../ai/documentReader"
import { isRecord } from "../configuration/phpValues"

export const OUTLINE_MAX_SECTIONS = 80
export const OUTLINE_TITLE_CHARACTERS = 150
export const OUTLINE_SUMMARY_CHARACTERS = 300
export const OUTLINE_MAX_FACTS = 40
export const OUTLINE_MAX_SUBJECT_FACTS = 200
export const OUTLINE_FACT_CHARACTERS = 600
export const OUTLINE_SECONDS = 240

export type OutlineSection = { titulo: string; desde: number; hasta: number; resumen: string }
export type OutlineFact = { dato: string; pagina: number; asignaturas?: string[] }
export type DocumentOutline = { resumen: string; datos: OutlineFact[]; secciones: OutlineSection[]; costo_usd?: number }

export type StoredFile = { fileId: string; disk: string; path: string }
export type OutlineSource = { originalId: string; title: string; indexed: boolean; pdf: StoredFile | null }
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

const oneLine = (text: string): string => text.replace(/\s+/gu, " ").trim()
const cut = (text: string, limit: number): string => [...text].slice(0, limit).join("").trim()
const isPage = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

const SUBJECT_EXAMPLE = ', {"dato": "Habilidades blandas: Adaptabilidad.", "pagina": 3, "asignaturas": ["Cálculo I", "Física"]}'
const BY_SUBJECT =
  "Si un dato vale solo para algunas asignaturas, agrega «asignaturas» con sus nombres como aparecen en el documento. Pasa completas las tablas por asignatura o por ciclo: un dato por cada valor distinto, con todas las asignaturas que lo comparten; los contenidos mínimos, un dato por asignatura."
const WITHOUT_SUBJECTS = "Deja fuera los datos que valen solo para algunas asignaturas y las tablas por asignatura o por ciclo."

function question(pages: number, bySubject: boolean): string {
  return [
    `Arma la ficha de este documento de ${pages} páginas para otro asistente, que ayuda a los docentes a llenar el sílabo de su asignatura. Con la ficha debe poder contestar lo más común sin abrir el documento.`,
    "Responde solo con un objeto JSON, sin texto antes ni después, con esta forma:",
    `{"resumen": "de qué trata y para qué sirve, en una línea", "datos": [{"dato": "Nota mínima para aprobar: 7 sobre 10.", "pagina": 12}${bySubject ? SUBJECT_EXAMPLE : ""}], "secciones": [{"titulo": "título tal como aparece", "desde": 1, "hasta": 2, "resumen": "una línea"}]}`,
    `En «datos» pon lo que un docente escribe o consulta al llenar su sílabo: componentes, porcentajes y notas de evaluación, nota mínima, asistencia, normas de conducta, habilidades, metodologías, técnicas, recursos, perfil y resultados de egreso, contenidos mínimos, bibliografía y requisitos del sílabo. Cada dato es corto, se entiende solo y lleva sus cifras y condiciones exactas; «pagina» es la página del archivo donde está. Los que valen para todas las asignaturas son como mucho ${OUTLINE_MAX_FACTS}.`,
    bySubject ? BY_SUBJECT : WITHOUT_SUBJECTS,
    "Deja fuera lo que no sirve para un sílabo: aprobaciones, resoluciones, matrículas, retiros, actas, trámites, convenios, presupuesto, infraestructura, historia y definiciones generales.",
    `Pon los capítulos y secciones en su orden, hasta ${OUTLINE_MAX_SECTIONS}. «desde» y «hasta» son números de página del archivo, de 1 a ${pages}. Si una parte no tiene título, ponle uno breve con su tema.`,
    "En los resúmenes no pongas páginas. En ninguna parte pongas datos personales.",
  ].join("\n")
}

function outlineFrom(answer: string, pages: number): DocumentOutline | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1))
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  const secciones = (Array.isArray(parsed.secciones) ? parsed.secciones : []).flatMap((item: unknown): OutlineSection[] => {
    if (!isRecord(item) || typeof item.titulo !== "string" || typeof item.resumen !== "string") return []
    const { desde, hasta } = item
    const titulo = oneLine(item.titulo)
    if (titulo === "" || [...titulo].length > OUTLINE_TITLE_CHARACTERS) return []
    if (!isPage(desde) || !isPage(hasta) || desde < 1 || hasta > pages || desde > hasta) return []
    return [{ titulo, desde, hasta, resumen: cut(oneLine(item.resumen), OUTLINE_SUMMARY_CHARACTERS) }]
  })
  const datos = (Array.isArray(parsed.datos) ? parsed.datos : []).flatMap((item: unknown): OutlineFact[] => {
    if (!isRecord(item) || typeof item.dato !== "string" || !isPage(item.pagina) || item.pagina < 1 || item.pagina > pages) return []
    const dato = cut(oneLine(item.dato), OUTLINE_FACT_CHARACTERS)
    const asignaturas = (Array.isArray(item.asignaturas) ? item.asignaturas : []).flatMap((name: unknown) => (typeof name === "string" && name.trim() !== "" ? [cut(oneLine(name), OUTLINE_TITLE_CHARACTERS)] : []))
    return dato === "" ? [] : [{ dato, pagina: item.pagina, ...(asignaturas.length === 0 ? {} : { asignaturas }) }]
  })
  const general = new Set(datos.filter(({ asignaturas }) => asignaturas === undefined).slice(0, OUTLINE_MAX_FACTS))
  const bySubject = new Set(datos.filter(({ asignaturas }) => asignaturas !== undefined).slice(0, OUTLINE_MAX_SUBJECT_FACTS))
  const resumen = typeof parsed.resumen === "string" ? cut(oneLine(parsed.resumen), OUTLINE_SUMMARY_CHARACTERS) : ""
  if (resumen === "" && secciones.length === 0 && datos.length === 0) return null
  return { resumen, datos: datos.filter((fact) => general.has(fact) || bySubject.has(fact)), secciones: secciones.sort((left, right) => left.desde - right.desde).slice(0, OUTLINE_MAX_SECTIONS) }
}

export async function buildSupportDocumentOutline(documentId: string, originalId: string, deps: SupportDocumentOutlineDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null || source.originalId !== originalId || source.indexed || source.pdf === null) return
  const reader = await deps.reader()
  if (reader === null) return
  const pdf = await deps.file(source.pdf.disk, source.pdf.path)
  const pages = await deps.pageCount(pdf)
  const documents = [{ number: 1, title: source.title, fileId: source.pdf.fileId, pdf }]
  let usd = 0
  const ask = async (bySubject: boolean): Promise<DocumentOutline | null> => {
    const before = usd
    try {
      const answer = await reader.read({ instructions: READER_INSTRUCTIONS, question: question(pages, bySubject), documents, seconds: OUTLINE_SECONDS }, (model, usage) => void (usd += costOf(model, usage, deps.now())))
      return outlineFrom(answer, pages)
    } catch (error) {
      if (!(error instanceof DocumentReaderUnavailable) || usd === before) throw error
      return null
    }
  }
  const outline = (await ask(true)) ?? (await ask(false))
  if (outline === null) throw new DocumentReaderUnavailable("la IA no devolvió una ficha válida.")
  await deps.store.saveOutline(documentId, originalId, { ...outline, costo_usd: roundedCost(usd) })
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
