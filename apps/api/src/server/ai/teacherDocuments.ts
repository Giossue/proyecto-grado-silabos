import type { Db } from "../../prisma/db"
import { record } from "../configuration/phpValues"
import { queryEmbedder, vectorLiteral, type QueryEmbedder } from "./embeddings"

export const MAX_HITS = 8
const MAX_TERMS = 12
const JOIN = "\n\n"

export type ListedDocument = { title: string; pages: number }
export type DocumentHit = { number: number; title: string; section: string; page: number; text: string }
export type DocumentSection = { title: string; from: number; to: number; summary: string }
export type DocumentPage = { page: number; text: string }

/** Support documents of the syllabus's career that have text and that Coordinación lets the AI read.
 * `list` numbers them from 1 for the whole answer, and the other methods take that number; only the fragments and the outline of each document's current file count.
 * `search` brings the chunks closest in meaning to the query. Chunks without a vector, or all of them when the embeddings service does not answer, are searched by words: those that contain more distinct words come first, each with the one before and after it. */
export type SupportDocuments = {
  list: ListedDocument[]
  search(query: string): Promise<DocumentHit[]>
  outline(number: number): Promise<DocumentSection[]>
  pages(number: number, from: number, to: number): Promise<DocumentPage[]>
}

type Fragment = { id: string; position: number; page: number; section: string; text: string }
type Passage = { id: string; from: number; to: number; best: Fragment }

/** Words of a query as an OR text-search query, without accents like the stored `tsvector`. */
export function searchTerms(query: string): string {
  const plain = query.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  const words = [...new Set(plain.match(/[\p{L}\p{N}]+/gu) ?? [])].filter((word) => word.length >= 2).slice(0, MAX_TERMS)
  return words.join(" | ")
}

/** The hits in the order found, each spanning the chunk before and after it; spans of one document that touch or overlap become one passage at the place of the first. */
function passagesOf(hits: Fragment[], around: Fragment[]): { best: Fragment; text: string }[] {
  const texts = new Map([...around, ...hits].map((fragment) => [`${fragment.id}:${fragment.position}`, fragment.text]))
  const passages: Passage[] = []
  for (const hit of hits) {
    const span = { id: hit.id, from: hit.position - 1, to: hit.position + 1, best: hit }
    const touching = passages.filter((passage) => passage.id === span.id && span.from <= passage.to + 1 && span.to >= passage.from - 1)
    const [first = null] = touching
    if (first === null) {
      passages.push(span)
      continue
    }
    first.from = Math.min(span.from, ...touching.map((passage) => passage.from))
    first.to = Math.max(span.to, ...touching.map((passage) => passage.to))
    for (const merged of touching.slice(1)) passages.splice(passages.indexOf(merged), 1)
  }
  return passages.map((passage) => {
    const positions = Array.from({ length: passage.to - passage.from + 1 }, (_, index) => `${passage.id}:${passage.from + index}`)
    return { best: passage.best, text: positions.flatMap((key) => texts.get(key) ?? []).join(JOIN) }
  })
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

function sectionsOf(stored: string): DocumentSection[] {
  const parsed: unknown = JSON.parse(stored)
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap((value: unknown) => {
    const item = record(value)
    if (typeof item.titulo !== "string" || typeof item.resumen !== "string" || !isWhole(item.desde) || !isWhole(item.hasta)) return []
    return [{ title: item.titulo, from: item.desde, to: item.hasta, summary: item.resumen }]
  })
}

export async function supportDocumentsOn(db: Db, syllabusId: string, embedQuery: QueryEmbedder = queryEmbedder()): Promise<SupportDocuments | null> {
  const [career] = await db.$queryRaw<{ id: string }[]>`select asignatura.carrera_id::text as id
    from silabos silabo
      inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
      inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
    where silabo.silabo_id = ${syllabusId}::uuid limit 1`
  if (!career) return null
  const documents = await db.$queryRaw<{ id: string; title: string; pages: number }[]>`select documento.documento_apoyo_id::text as id,
      documento.titulo_documento as title, max(fragmento.pagina_fragmento)::int as pages
    from documentos_apoyo documento
      inner join fragmentos_documento_apoyo fragmento on fragmento.documento_apoyo_id = documento.documento_apoyo_id and fragmento.archivo_id = documento.archivo_id
    where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa
    group by documento.documento_apoyo_id
    order by documento.titulo_documento asc, documento.documento_apoyo_id asc`
  if (documents.length === 0) return null
  const numbers = new Map(documents.map((document, index) => [document.id, index + 1]))
  const idOf = (number: number): string | null => documents[number - 1]?.id ?? null
  const numeric = (fragment: Fragment): Fragment => ({ ...fragment, position: Number(fragment.position), page: Number(fragment.page) })
  const hitOf = (fragment: Fragment, text: string): DocumentHit => {
    const number = numbers.get(fragment.id)!
    return { number, title: documents[number - 1].title, section: fragment.section, page: fragment.page, text }
  }
  const byMeaning = async (vector: number[]): Promise<DocumentHit[]> => {
    const found = await db.$queryRaw<Fragment[]>`select documento.documento_apoyo_id::text as id, fragmento.posicion_fragmento::int as position,
        fragmento.pagina_fragmento::int as page, fragmento.seccion_fragmento as section, fragmento.texto_fragmento as text
      from fragmentos_documento_apoyo fragmento
        inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id
      where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa and fragmento.vector_fragmento is not null
      order by fragmento.vector_fragmento <=> ${vectorLiteral(vector)}::vector asc, documento.titulo_documento asc, fragmento.posicion_fragmento asc
      limit ${MAX_HITS}`
    return found.filter((hit) => numbers.has(hit.id)).map(numeric).map((hit) => hitOf(hit, hit.text))
  }
  const byWords = async (query: string, onlyWithoutVector: boolean): Promise<DocumentHit[]> => {
    const terms = searchTerms(query)
    if (terms === "") return []
    const found = await db.$queryRaw<Fragment[]>`select documento.documento_apoyo_id::text as id, fragmento.posicion_fragmento::int as position,
        fragmento.pagina_fragmento::int as page, fragmento.seccion_fragmento as section, fragmento.texto_fragmento as text
      from fragmentos_documento_apoyo fragmento
        inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id,
        to_tsquery('spanish', ${terms}) consulta
      where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa and fragmento.busqueda_fragmento @@ consulta
        and (fragmento.vector_fragmento is null or not ${onlyWithoutVector}::boolean)
      order by (select count(*) from unnest(string_to_array(${terms}, ' | ')) palabra where fragmento.busqueda_fragmento @@ to_tsquery('spanish', palabra)) desc,
        ts_rank_cd(fragmento.busqueda_fragmento, consulta) desc, documento.titulo_documento asc, fragmento.posicion_fragmento asc
      limit ${MAX_HITS}`
    const hits = found.filter((hit) => numbers.has(hit.id))
    if (hits.length === 0) return []
    const around = await db.$queryRaw<Fragment[]>`select fragmento.documento_apoyo_id::text as id, fragmento.posicion_fragmento::int as position,
        fragmento.pagina_fragmento::int as page, fragmento.seccion_fragmento as section, fragmento.texto_fragmento as text
      from fragmentos_documento_apoyo fragmento
        inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id
        inner join unnest(${hits.map((hit) => hit.id)}::uuid[], ${hits.map((hit) => Number(hit.position))}::int[]) encontrado (documento_id, posicion)
          on encontrado.documento_id = fragmento.documento_apoyo_id and fragmento.posicion_fragmento between encontrado.posicion - 1 and encontrado.posicion + 1
      where documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa`
    return passagesOf(hits.map(numeric), around.map(numeric)).map(({ best, text }) => hitOf(best, text))
  }
  return {
    list: documents.map((document) => ({ title: document.title, pages: Number(document.pages) })),
    async search(query) {
      const vector = await embedQuery(query)
      if (vector === null) return byWords(query, false)
      const [near, unvectored] = [await byMeaning(vector), await byWords(query, true)]
      return near.length >= unvectored.length ? near.flatMap((hit, index) => [hit, ...unvectored.slice(index, index + 1)]) : unvectored.flatMap((hit, index) => [...near.slice(index, index + 1), hit])
    },
    async outline(number) {
      const id = idOf(number)
      if (id === null) return []
      const [row] = await db.$queryRaw<{ sections: string }[]>`select documento.indice_documento::text as sections
        from documentos_apoyo documento
        where documento.documento_apoyo_id = ${id}::uuid and documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa
          and documento.indice_archivo_id = documento.archivo_id`
      return row ? sectionsOf(row.sections) : []
    },
    async pages(number, from, to) {
      const id = idOf(number)
      if (id === null) return []
      const rows = await db.$queryRaw<{ page: number; text: string }[]>`select fragmento.pagina_fragmento::int as page, fragmento.texto_fragmento as text
        from fragmentos_documento_apoyo fragmento
          inner join documentos_apoyo documento on documento.documento_apoyo_id = fragmento.documento_apoyo_id and documento.archivo_id = fragmento.archivo_id
        where fragmento.documento_apoyo_id = ${id}::uuid and documento.carrera_id = ${career.id}::uuid and documento.lectura_ia_activa
          and fragmento.pagina_fragmento between ${from} and ${to}
        order by fragmento.pagina_fragmento asc, fragmento.posicion_fragmento asc`
      const pages = new Map<number, string[]>()
      for (const row of rows) {
        const page = Number(row.page)
        pages.set(page, [...(pages.get(page) ?? []), row.text])
      }
      return [...pages].map(([page, texts]) => ({ page, text: texts.join(JOIN) }))
    },
  }
}
