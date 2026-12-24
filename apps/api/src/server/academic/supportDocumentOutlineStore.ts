import { Prisma } from "../../generated/prisma/client"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { saveDocumentConsumption } from "../ai/consumption"
import type { SupportDocumentOutlineStore } from "./supportDocumentOutline"

const STORED = Prisma.raw("(documento.indice_archivo_id is not distinct from documento.archivo_id and documento.indice_documento is not null)")
export const INDEXED = Prisma.sql`(${STORED} and jsonb_exists(documento.indice_documento, 'tablas'))`

export function createSupportDocumentOutlineStore(prisma: PrismaService): SupportDocumentOutlineStore {
  return {
    async source(documentId) {
      const [row] = await prisma.$queryRaw<{ original: string; title: string; indexed: boolean; stored: boolean; career: string | null; user: string; disk: string; path: string }[]>`select
          documento.archivo_id::text as original, tipo.nombre_tipo as title, ${INDEXED} as indexed, ${STORED} as stored,
          documento.carrera_id::text as career, documento.subido_por::text as "user", archivo.disco as disk, archivo.ruta_archivo as path
        from documentos_apoyo documento
          inner join tipos_documento_apoyo tipo on tipo.tipo_documento_apoyo_id = documento.tipo_documento_apoyo_id
          inner join archivos archivo on archivo.archivo_id = documento.archivo_id
        where documento.documento_apoyo_id = ${documentId}::uuid limit 1`
      return row ? { originalId: row.original, title: row.title, indexed: row.indexed, stored: row.stored, careerId: row.career, uploadedBy: row.user, pdf: { fileId: row.original, disk: row.disk, path: row.path } } : null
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
    saveConsumption: (documentId, { careerId, uploadedBy }, spent) => saveDocumentConsumption(prisma, { documentId, careerId, userId: uploadedBy }, spent),
    missing: () => prisma.$queryRaw<{ documentId: string; originalId: string }[]>`select
        documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
      from documentos_apoyo documento
      where not ${INDEXED}
      order by documento.subido_en asc, documento.documento_apoyo_id asc`,
  }
}
