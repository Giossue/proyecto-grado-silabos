import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { uuidList } from "../../prisma/sql"
import { storageWriter } from "../http/storageWriter"
import { manySyllabusFacts } from "../syllabus/draftFieldStore"
import { rowsOf, syllabusDetails } from "../syllabus/teacherSyllabusQueries"
import { EXPORT_DISK } from "./syllabusExport"
import type { SyllabusArchiveDeps } from "./syllabusArchive"

async function approvedPdfPaths(executor: Db, ids: string[]): Promise<Map<string, string>> {
  const rows = await rowsOf<{ id: string; path: string }>(
    executor,
    Prisma.sql`select distinct on (revision.silabo_id) revision.silabo_id::text as id, archivos.ruta_archivo as path
      from revisiones_silabo revision
        inner join exportaciones_silabo on exportaciones_silabo.revision_silabo_id = revision.revision_silabo_id and exportaciones_silabo.estado_exportacion = 'completado'
        inner join archivos on archivos.archivo_id = exportaciones_silabo.archivo_pdf_id and archivos.disco = ${EXPORT_DISK}
      where revision.silabo_id in (${uuidList(ids)})
        and revision.numero_revision = (select max(ultima.numero_revision) from revisiones_silabo ultima where ultima.silabo_id = revision.silabo_id)
      order by revision.silabo_id, exportaciones_silabo.solicitado_en desc`,
  )
  return new Map(rows.map((row) => [row.id, row.path]))
}

export function syllabusArchiveDeps(executor: Db): SyllabusArchiveDeps {
  return {
    async syllabi(ids, userId) {
      const [facts, details, paths] = await Promise.all([manySyllabusFacts(executor, ids, userId), syllabusDetails(executor, ids), approvedPdfPaths(executor, ids)])
      const factsById = new Map(facts.map((row) => [row.id, row]))
      return details.flatMap((row) => {
        const found = factsById.get(row.id)
        return found === undefined ? [] : [{ ...found, subject: row.subject, parallel: row.parallel, career: row.career, period: row.period, path: paths.get(row.id) ?? null }]
      })
    },
    read: (path) => storageWriter().get(EXPORT_DISK, path),
  }
}
