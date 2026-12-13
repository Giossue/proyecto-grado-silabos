import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { OUTLINE_MIN_CHARACTERS, type SupportDocumentOutlineStore } from "./supportDocumentOutline"

const PAGE_JOIN = "\n\n"

export function createSupportDocumentOutlineStore(prisma: PrismaService): SupportDocumentOutlineStore {
  return {
    async source(documentId) {
      const [row] = await prisma.$queryRaw<{ original: string; title: string; aiReading: boolean; indexed: boolean }[]>`select
          documento.archivo_id::text as original, documento.titulo_documento as title, documento.lectura_ia_activa as "aiReading",
          exists (select 1 from indices_documento_apoyo indice
            where indice.documento_apoyo_id = documento.documento_apoyo_id and indice.archivo_id = documento.archivo_id) as indexed
        from documentos_apoyo documento
        where documento.documento_apoyo_id = ${documentId}::uuid limit 1`
      return row ? { originalId: row.original, title: row.title, aiReading: row.aiReading, indexed: row.indexed } : null
    },
    async pages(documentId) {
      const rows = await prisma.$queryRaw<{ page: number; text: string }[]>`select fragmento.pagina_fragmento::int as page,
          string_agg(fragmento.texto_fragmento, ${PAGE_JOIN}::text order by fragmento.posicion_fragmento) as text
        from fragmentos_documento_apoyo fragmento
          inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id
        where fragmento.documento_apoyo_id = ${documentId}::uuid
        group by fragmento.pagina_fragmento
        order by fragmento.pagina_fragmento asc`
      return rows.map((row) => ({ page: Number(row.page), text: row.text }))
    },
    saveOutline: (documentId, originalId, sections) =>
      inTransaction(prisma, async (tx) => {
        const [row] = await tx.$queryRaw<{ original: string }[]>`select archivo_id::text as original from documentos_apoyo
          where documento_apoyo_id = ${documentId}::uuid limit 1 for update`
        if (row?.original !== originalId) return false
        await tx.$executeRaw`insert into indices_documento_apoyo (documento_apoyo_id, archivo_id, secciones_indice)
          values (${documentId}::uuid, ${originalId}::uuid, ${JSON.stringify(sections)}::jsonb)
          on conflict (documento_apoyo_id) do update
            set archivo_id = excluded.archivo_id, secciones_indice = excluded.secciones_indice, creado_en = now()`
        return true
      }),
    async missing() {
      return prisma.$queryRaw<{ documentId: string; originalId: string }[]>`select
          documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId"
        from documentos_apoyo documento
          inner join fragmentos_documento_apoyo fragmento
            on fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id
        where documento.lectura_ia_activa
          and not exists (select 1 from indices_documento_apoyo indice
            where indice.documento_apoyo_id = documento.documento_apoyo_id and indice.archivo_id = documento.archivo_id)
        group by documento.documento_apoyo_id
        having sum(char_length(fragmento.texto_fragmento)) + 2 * (count(*) - count(distinct fragmento.pagina_fragmento)) >= ${OUTLINE_MIN_CHARACTERS}::int
        order by documento.subido_en asc, documento.documento_apoyo_id asc`
    },
  }
}
