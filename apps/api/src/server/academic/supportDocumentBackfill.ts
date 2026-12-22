import type { PrismaService } from "../../prisma/prisma.service"
import { VIEW_READY } from "./supportDocumentWrites"

export type DocumentFile = { documentId: string; originalId: string }
export type QueueReport = { pending: number; dispatched: number; failed: number }

export function unreadDocuments(prisma: PrismaService): Promise<DocumentFile[]> {
  return prisma.$queryRaw<DocumentFile[]>`select
      documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
    from documentos_apoyo documento
    where documento.estado_vista = ${VIEW_READY} and not exists (select 1 from fragmentos_documento_apoyo fragmento
      where fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id)
    order by documento.subido_en asc, documento.documento_apoyo_id asc`
}

export async function queueDocuments(documents: DocumentFile[], dispatch: (documentId: string, originalId: string) => Promise<unknown>, warn: (message: string, context: Record<string, string>) => void): Promise<QueueReport> {
  let dispatched = 0
  for (const document of documents) {
    try {
      await dispatch(document.documentId, document.originalId)
      dispatched++
    } catch (error) {
      warn("No se pudo encolar un documento de apoyo.", { documento_apoyo_id: document.documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { pending: documents.length, dispatched, failed: documents.length - dispatched }
}
