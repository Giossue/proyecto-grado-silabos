import { Prisma } from "../../generated/prisma/client"
import type { PrismaService } from "../../prisma/prisma.service"
import { vectorLiteral } from "../ai/embeddings"
import type { DocumentFile, SupportDocumentVectorStore } from "./supportDocumentVectors"
import { VIEW_READY } from "./supportDocumentWrites"

export function createSupportDocumentVectorStore(prisma: PrismaService): SupportDocumentVectorStore {
  return {
    pending: (documentId, originalId) => prisma.$queryRaw<{ id: string; text: string }[]>`select
        fragmento.fragmento_documento_apoyo_id::text as id, fragmento.texto_fragmento as text
      from fragmentos_documento_apoyo fragmento
      where fragmento.documento_apoyo_id = ${documentId}::uuid and fragmento.archivo_id = ${originalId}::uuid and fragmento.vector_fragmento is null
      order by fragmento.posicion_fragmento asc`,
    async save(rows) {
      if (rows.length === 0) return
      const values = rows.map((row) => Prisma.sql`(${row.id}::uuid, ${vectorLiteral(row.vector)}::vector)`)
      await prisma.$executeRaw`update fragmentos_documento_apoyo fragmento set vector_fragmento = nuevo.vector
        from (values ${Prisma.join(values)}) as nuevo (id, vector)
        where fragmento.fragmento_documento_apoyo_id = nuevo.id`
    },
    missing: () => prisma.$queryRaw<DocumentFile[]>`select
        documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
      from documentos_apoyo documento
      where exists (select 1 from fragmentos_documento_apoyo fragmento
        where fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id and fragmento.vector_fragmento is null)
      order by documento.subido_en asc, documento.documento_apoyo_id asc`,
    unread: () => prisma.$queryRaw<DocumentFile[]>`select
        documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
      from documentos_apoyo documento
      where documento.estado_vista = ${VIEW_READY} and not exists (select 1 from fragmentos_documento_apoyo fragmento
        where fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id)
      order by documento.subido_en asc, documento.documento_apoyo_id asc`,
  }
}
