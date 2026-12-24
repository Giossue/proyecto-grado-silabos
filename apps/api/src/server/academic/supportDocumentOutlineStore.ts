import { Prisma } from "../../generated/prisma/client"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import type { SupportDocumentOutlineStore } from "./supportDocumentOutline"
import { VIEW_READY } from "./supportDocumentWrites"

export const INDEXED = Prisma.raw("(documento.indice_archivo_id is not distinct from documento.archivo_id and documento.indice_documento is not null and jsonb_exists(documento.indice_documento, 'datos'))")

export function createSupportDocumentOutlineStore(prisma: PrismaService): SupportDocumentOutlineStore {
  return {
    async source(documentId) {
      const [row] = await prisma.$queryRaw<{ original: string; title: string; indexed: boolean; file: string | null; disk: string | null; path: string | null }[]>`select
          documento.archivo_id::text as original, documento.titulo_documento as title,
          ${INDEXED} as indexed,
          vista.archivo_id::text as file, vista.disco as disk, vista.ruta_archivo as path
        from documentos_apoyo documento
          left join archivos vista on vista.archivo_id = documento.archivo_vista_id and documento.estado_vista = ${VIEW_READY}
        where documento.documento_apoyo_id = ${documentId}::uuid limit 1`
      if (!row) return null
      const pdf = row.file === null || row.disk === null || row.path === null ? null : { fileId: row.file, disk: row.disk, path: row.path }
      return { originalId: row.original, title: row.title, indexed: row.indexed, pdf }
    },
    saveOutline: (documentId, originalId, outline) =>
      inTransaction(prisma, async (tx) => {
        const [row] = await tx.$queryRaw<{ original: string }[]>`select archivo_id::text as original from documentos_apoyo
          where documento_apoyo_id = ${documentId}::uuid limit 1 for update`
        if (row?.original !== originalId) return false
        await tx.$executeRaw`update documentos_apoyo
          set indice_documento = ${JSON.stringify(outline)}::jsonb, indice_archivo_id = ${originalId}::uuid
          where documento_apoyo_id = ${documentId}::uuid`
        return true
      }),
    missing: () => prisma.$queryRaw<{ documentId: string; originalId: string }[]>`select
        documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
      from documentos_apoyo documento
      where documento.estado_vista = ${VIEW_READY} and not ${INDEXED}
      order by documento.subido_en asc, documento.documento_apoyo_id asc`,
  }
}
