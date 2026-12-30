import type { Db } from "../../prisma/db"
import { record } from "../configuration/phpValues"
import { storageWriter, type StorageWriter } from "../http/storageWriter"

export type ListedDocument = { title: string; topic: string; bytes: number; fileId: string }
export type DocumentFact = { text: string; page: number; subjects: string[] }
export type DocumentTable = { title: string; from: number; to: number; columns: string[]; rows: string[][] }
export type DocumentSection = { title: string; from: number; to: number; topic: string; summary: string }
export type DocumentIndex = { facts: DocumentFact[]; tables: DocumentTable[]; sections: DocumentSection[] }
export type DocumentFile = { fileId: string; pdf: Buffer }

export type SupportDocuments = {
  list: ListedDocument[]
  index(number: number): DocumentIndex
  file(number: number): Promise<DocumentFile>
}

type Row = { title: string; file: string; disk: string; path: string; bytes: number; outline: string | null }

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])
const records = (value: unknown) => (Array.isArray(value) ? value.map(record) : [])
const NO_INDEX: DocumentIndex = { facts: [], tables: [], sections: [] }
const textOf = (value: unknown): string => (typeof value === "string" ? value : "")

function outlineOf(stored: string | null): DocumentIndex & { topic: string } {
  const parsed = record(stored === null ? null : JSON.parse(stored))
  if (typeof parsed.trata !== "string") return { topic: textOf(parsed.resumen), ...NO_INDEX }
  return {
    topic: parsed.trata,
    facts: records(parsed.datos).flatMap(({ dato, pagina, asignaturas }) =>
      typeof dato === "string" && dato.trim() !== "" && isWhole(pagina)
        ? [{ text: dato, page: pagina, subjects: texts(asignaturas) }]
        : [],
    ),
    tables: records(parsed.tablas).flatMap(({ titulo, desde, hasta, columnas, filas }) =>
      typeof titulo === "string" && isWhole(desde) && isWhole(hasta) && Array.isArray(filas) ? [{ title: titulo, from: desde, to: hasta, columns: texts(columnas), rows: filas.map(texts) }] : [],
    ),
    sections: records(parsed.secciones).flatMap(({ titulo, desde, hasta, trata, resumen }) => (typeof titulo === "string" && isWhole(desde) && isWhole(hasta) ? [{ title: titulo, from: desde, to: hasta, topic: textOf(trata), summary: textOf(resumen) }] : [])),
  }
}

export async function supportDocumentsOn(db: Db, syllabusId: string, storage: () => Pick<StorageWriter, "get"> = storageWriter): Promise<SupportDocuments | null> {
  const rows = await db.$queryRaw<Row[]>`select tipo.nombre_tipo as title, archivo.archivo_id::text as file, archivo.disco as disk,
      archivo.ruta_archivo as path, archivo.tamano_bytes::float8 as bytes,
      case when documento.indice_archivo_id = documento.archivo_id then documento.indice_documento::text end as outline
    from silabos silabo
      inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
      inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
      inner join documentos_apoyo documento on documento.carrera_id = asignatura.carrera_id or documento.carrera_id is null
      inner join tipos_documento_apoyo tipo on tipo.tipo_documento_apoyo_id = documento.tipo_documento_apoyo_id
      inner join archivos archivo on archivo.archivo_id = documento.archivo_id
    where silabo.silabo_id = ${syllabusId}::uuid
    order by tipo.creado_en asc, tipo.tipo_documento_apoyo_id asc`
  if (rows.length === 0) return null
  const outlines = rows.map((row) => outlineOf(row.outline))
  return {
    list: rows.map((row, index) => ({ title: row.title, topic: outlines[index].topic, bytes: Number(row.bytes), fileId: row.file })),
    index(number) {
      const found = outlines[number - 1]
      return found === undefined ? NO_INDEX : { facts: found.facts, tables: found.tables, sections: found.sections }
    },
    async file(number) {
      const row = rows[number - 1]
      return { fileId: row.file, pdf: await storage().get(row.disk, row.path) }
    },
  }
}
