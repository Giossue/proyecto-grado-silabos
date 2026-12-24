import type { Db } from "../../prisma/db"
import { record } from "../configuration/phpValues"
import { storageWriter, type StorageWriter } from "../http/storageWriter"

export type ListedDocument = { title: string; summary: string; bytes: number; fileId: string }
export type DocumentFact = { text: string; page: number; subjects: string[] }
export type DocumentCard = { facts: DocumentFact[]; sections: { title: string; from: number; to: number }[] }
export type DocumentFile = { fileId: string; pdf: Buffer }

export type SupportDocuments = {
  list: ListedDocument[]
  card(number: number): DocumentCard
  file(number: number): Promise<DocumentFile>
}

type Row = { title: string; file: string; disk: string; path: string; bytes: number; outline: string | null }

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

const records = (value: unknown) => (Array.isArray(value) ? value.map(record) : [])
const NO_CARD: DocumentCard = { facts: [], sections: [] }

function outlineOf(stored: string | null): DocumentCard & { summary: string } {
  const parsed = record(stored === null ? null : JSON.parse(stored))
  return {
    summary: typeof parsed.resumen === "string" ? parsed.resumen : "",
    facts: records(parsed.datos).flatMap(({ dato, pagina, asignaturas }) =>
      typeof dato === "string" && dato.trim() !== "" && isWhole(pagina)
        ? [{ text: dato, page: pagina, subjects: Array.isArray(asignaturas) ? asignaturas.filter((name): name is string => typeof name === "string") : [] }]
        : [],
    ),
    sections: records(parsed.secciones).flatMap(({ titulo, desde, hasta }) => (typeof titulo === "string" && isWhole(desde) && isWhole(hasta) ? [{ title: titulo, from: desde, to: hasta }] : [])),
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
    list: rows.map((row, index) => ({ title: row.title, summary: outlines[index].summary, bytes: Number(row.bytes), fileId: row.file })),
    card(number) {
      const found = outlines[number - 1]
      return found === undefined ? NO_CARD : { facts: found.facts, sections: found.sections }
    },
    async file(number) {
      const row = rows[number - 1]
      return { fileId: row.file, pdf: await storage().get(row.disk, row.path) }
    },
  }
}
