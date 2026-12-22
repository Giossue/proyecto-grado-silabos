import type { Db } from "../../prisma/db"
import { record } from "../configuration/phpValues"
import { VIEW_READY } from "../academic/supportDocumentWrites"
import { storageWriter, type StorageWriter } from "../http/storageWriter"

export type ListedDocument = { title: string; summary: string; bytes: number }
export type DocumentSection = { title: string; from: number; to: number; summary: string }
export type DocumentFile = { fileId: string; pdf: Buffer }

export type SupportDocuments = {
  list: ListedDocument[]
  outline(number: number): DocumentSection[]
  file(number: number): Promise<DocumentFile>
}

type Row = { title: string; file: string; disk: string; path: string; bytes: number; outline: string | null }

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

function outlineOf(stored: string | null): { summary: string; sections: DocumentSection[] } {
  const parsed = record(stored === null ? null : JSON.parse(stored))
  const sections = Array.isArray(parsed.secciones) ? parsed.secciones : []
  return {
    summary: typeof parsed.resumen === "string" ? parsed.resumen : "",
    sections: sections.flatMap((value: unknown) => {
      const item = record(value)
      if (typeof item.titulo !== "string" || typeof item.resumen !== "string" || !isWhole(item.desde) || !isWhole(item.hasta)) return []
      return [{ title: item.titulo, from: item.desde, to: item.hasta, summary: item.resumen }]
    }),
  }
}

export async function supportDocumentsOn(db: Db, syllabusId: string, storage: () => Pick<StorageWriter, "get"> = storageWriter): Promise<SupportDocuments | null> {
  const rows = await db.$queryRaw<Row[]>`select documento.titulo_documento as title, vista.archivo_id::text as file, vista.disco as disk,
      vista.ruta_archivo as path, vista.tamano_bytes::float8 as bytes,
      case when documento.indice_archivo_id = documento.archivo_id then documento.indice_documento::text end as outline
    from silabos silabo
      inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
      inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
      inner join documentos_apoyo documento on documento.carrera_id = asignatura.carrera_id and documento.estado_vista = ${VIEW_READY}
      inner join archivos vista on vista.archivo_id = documento.archivo_vista_id
    where silabo.silabo_id = ${syllabusId}::uuid
    order by documento.titulo_documento asc, documento.documento_apoyo_id asc`
  if (rows.length === 0) return null
  const outlines = rows.map((row) => outlineOf(row.outline))
  return {
    list: rows.map((row, index) => ({ title: row.title, summary: outlines[index].summary, bytes: Number(row.bytes) })),
    outline: (number) => outlines[number - 1]?.sections ?? [],
    async file(number) {
      const row = rows[number - 1]
      return { fileId: row.file, pdf: await storage().get(row.disk, row.path) }
    },
  }
}
