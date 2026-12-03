import type { Db } from "../../prisma/db"

export const MAX_HITS = 5
const MAX_TERMS = 12

export type DocumentHit = { title: string; page: number; text: string }

/** Support documents of the syllabus's career that have text and that Coordinación lets the AI read: their titles, and a search over their chunks.
 * Chunks that contain more distinct words of the query come first, so a chunk naming the subject beats one that only repeats a common word. */
export type SupportDocuments = { titles: string[]; search(query: string): Promise<DocumentHit[]> }

/** Words of a query as an OR text-search query, without accents like the stored `tsvector`. */
export function searchTerms(query: string): string {
  const plain = query.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  const words = [...new Set(plain.match(/[\p{L}\p{N}]+/gu) ?? [])].filter((word) => word.length >= 2).slice(0, MAX_TERMS)
  return words.join(" | ")
}

export async function supportDocumentsOn(db: Db, syllabusId: string): Promise<SupportDocuments | null> {
  const [career] = await db.$queryRaw<{ id: string }[]>`select asignatura.carrera_id::text as id
    from silabos silabo
      inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
      inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
    where silabo.silabo_id = ${syllabusId}::uuid limit 1`
  if (!career) return null
  const documents = await db.$queryRaw<{ title: string }[]>`select documento.titulo_documento as title from documentos_apoyo documento
    where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa
      and exists (select 1 from fragmentos_documento_apoyo fragmento where fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id)
    order by documento.titulo_documento asc`
  if (documents.length === 0) return null
  return {
    titles: documents.map((document) => document.title),
    async search(query) {
      const terms = searchTerms(query)
      if (terms === "") return []
      const rows = await db.$queryRaw<{ title: string; page: number; text: string }[]>`select documento.titulo_documento as title, fragmento.pagina_fragmento::int as page,
          fragmento.texto_fragmento as text
        from fragmentos_documento_apoyo fragmento
          inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id,
          to_tsquery('spanish', ${terms}) consulta
        where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa and fragmento.busqueda_fragmento @@ consulta
        order by (select count(*) from unnest(string_to_array(${terms}, ' | ')) palabra where fragmento.busqueda_fragmento @@ to_tsquery('spanish', palabra)) desc,
          ts_rank_cd(fragmento.busqueda_fragmento, consulta) desc, documento.titulo_documento asc, fragmento.posicion_fragmento asc
        limit ${MAX_HITS}`
      return rows.map((row) => ({ title: row.title, page: Number(row.page), text: row.text }))
    },
  }
}
