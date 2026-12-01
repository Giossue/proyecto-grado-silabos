import { Prisma } from "../../generated/prisma/client"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import type { SupportDocumentTextStore } from "./supportDocumentText"
import { VIEW_PENDING } from "./supportDocumentWrites"

const INSERT_BATCH = 200

export function createSupportDocumentTextStore(prisma: PrismaService): SupportDocumentTextStore {
  return {
    async source(documentId) {
      const [row] = await prisma.$queryRaw<{ original: string; originalDisk: string; originalPath: string; view: string; disk: string | null; path: string | null }[]>`select
          documento.archivo_id::text as original, original.disco as "originalDisk", original.ruta_archivo as "originalPath",
          documento.estado_vista as view, vista.disco as disk, vista.ruta_archivo as path
        from documentos_apoyo documento
          inner join archivos original on original.archivo_id = documento.archivo_id
          left join archivos vista on vista.archivo_id = documento.archivo_vista_id
        where documento.documento_apoyo_id = ${documentId}::uuid limit 1`
      if (!row || (row.view === VIEW_PENDING && row.disk === null && !row.originalPath.toLowerCase().endsWith(".xlsx"))) return null
      return {
        originalId: row.original,
        original: { disk: row.originalDisk, path: row.originalPath },
        pdf: row.disk === null || row.path === null ? null : { disk: row.disk, path: row.path },
      }
    },
    replaceChunks: (documentId, originalId, chunks, newId) =>
      inTransaction(prisma, async (tx) => {
        const [row] = await tx.$queryRaw<{ original: string }[]>`select archivo_id::text as original from documentos_apoyo
          where documento_apoyo_id = ${documentId}::uuid limit 1 for update`
        if (row?.original !== originalId) return false
        await tx.$executeRaw`delete from fragmentos_documento_apoyo where documento_apoyo_id = ${documentId}::uuid`
        for (let start = 0; start < chunks.length; start += INSERT_BATCH) {
          const rows = chunks
            .slice(start, start + INSERT_BATCH)
            .map((chunk) => Prisma.sql`(${newId()}::uuid, ${documentId}::uuid, ${originalId}::uuid, ${chunk.page}, ${chunk.position}, ${chunk.text})`)
          await tx.$executeRaw`insert into fragmentos_documento_apoyo
            (fragmento_documento_apoyo_id, documento_apoyo_id, archivo_id, pagina_fragmento, posicion_fragmento, texto_fragmento)
            values ${Prisma.join(rows)}`
        }
        return true
      }),
  }
}
