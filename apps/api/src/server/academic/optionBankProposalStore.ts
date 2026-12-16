import { Prisma } from "../../generated/prisma/client"
import { inTransaction, type Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch, jsonbValue } from "../../prisma/sql"
import type { PhpRecord } from "../configuration/phpValues"

export const PROPOSAL_PENDING = "pendiente"
export const PROPOSAL_RUNNING = "en_ejecucion"
export const PROPOSAL_DONE = "completado"
export const PROPOSAL_FAILED = "fallido"
export const STALE_MINUTES = 15

export type ProposalFile = { name: string; path: string; extension: string }
export type ProposalRequest = { documents: string[]; file: ProposalFile | null; request: string }
export type ProposalRecord = { id: string; userId: string; careerId: string; state: string; content: PhpRecord; errorCode: string | null; input: ProposalRequest }
export type ProposalChange = { state: string; content: PhpRecord; errorCode: string | null; completedAt: number | null }
export type DocumentText = { id: string; title: string; text: string }

export interface OptionBankProposalTx {
  lockProposal(id: string): Promise<ProposalRecord | null>
  updateProposal(id: string, change: ProposalChange): Promise<void>
}

export interface OptionBankProposalStore extends OptionBankProposalTx {
  transaction<T>(work: (tx: OptionBankProposalTx) => Promise<T>): Promise<T>
  careerActive(careerId: string): Promise<boolean>
  careerName(careerId: string): Promise<string | null>
  ownDocuments(careerId: string, ids: readonly string[]): Promise<string[]>
  openProposal(userId: string, careerId: string): Promise<string | null>
  create(proposal: { requestId: string; answerId: string; userId: string; careerId: string; input: ProposalRequest }): Promise<void>
  proposal(id: string): Promise<ProposalRecord | null>
  documentTexts(careerId: string, ids: readonly string[]): Promise<DocumentText[]>
}

type Row = { id: string; userId: string; careerId: string; state: string; content: unknown; errorCode: string | null; input: unknown }

const asRecord = (value: unknown): PhpRecord => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as PhpRecord) : {})

function requestOf(value: unknown): ProposalRequest {
  const entry = asRecord(asRecord(value).entrada)
  const file = asRecord(entry.archivo)
  return {
    documents: Array.isArray(entry.documentos) ? entry.documentos.filter((id): id is string => typeof id === "string") : [],
    file: typeof file.ruta === "string" ? { name: String(file.nombre ?? ""), path: file.ruta, extension: String(file.extension ?? "") } : null,
    request: typeof entry.indicacion === "string" ? entry.indicacion : "",
  }
}

const recordOf = (row: Row | undefined): ProposalRecord | null =>
  row === undefined ? null : { id: row.id, userId: row.userId, careerId: row.careerId, state: row.state, content: asRecord(row.content), errorCode: row.errorCode, input: requestOf(row.input) }

function proposalWhere(db: Db, id: string, lock: boolean): Promise<Row[]> {
  return db.$queryRaw<Row[]>`select a.mensaje_ia_id::text as id, s.usuario_id::text as "userId", s.carrera_id::text as "careerId", a.estado as state,
      a.contenido_mensaje as content, a.codigo_error as "errorCode", q.contenido_mensaje as input
    from mensajes_ia a
      inner join sesiones_ia s on s.sesion_ia_id = a.sesion_ia_id
      inner join mensajes_ia q on q.mensaje_ia_id = a.respuesta_a_id
    where a.mensaje_ia_id = ${id}::uuid and a.rol = 'asistente' and s.carrera_id is not null
    ${lock ? Prisma.sql`for update of a` : Prisma.empty}`
}

function txOn(db: Db): OptionBankProposalTx {
  return {
    lockProposal: async (id) => recordOf((await proposalWhere(db, id, true))[0]),
    async updateProposal(id, change) {
      await db.$executeRaw`update mensajes_ia set estado = ${change.state}, contenido_mensaje = ${jsonbValue(JSON.stringify(change.content))},
          codigo_error = ${change.errorCode}, completado_en = ${change.completedAt === null ? Prisma.sql`null` : fromEpoch(change.completedAt)}
        where mensaje_ia_id = ${id}::uuid and rol = 'asistente'`
    },
  }
}

const requestContent = (input: ProposalRequest): PhpRecord => ({
  entrada: {
    documentos: input.documents,
    archivo: input.file === null ? null : { nombre: input.file.name, ruta: input.file.path, extension: input.file.extension },
    indicacion: input.request,
  },
})

export function createOptionBankProposalStore(prisma: PrismaService): OptionBankProposalStore {
  return {
    ...txOn(prisma),
    transaction: (work) => inTransaction(prisma, (tx) => work(txOn(tx))),
    async careerActive(careerId) {
      const [row] = await prisma.$queryRaw<{ id: string }[]>`select carrera_id::text as id from carreras where carrera_id = ${careerId}::uuid and carrera_activa = true`
      return row !== undefined
    },
    async careerName(careerId) {
      const [row] = await prisma.$queryRaw<{ name: string }[]>`select nombre_carrera as name from carreras where carrera_id = ${careerId}::uuid`
      return row?.name ?? null
    },
    async ownDocuments(careerId, ids) {
      if (ids.length === 0) return []
      const rows = await prisma.$queryRaw<{ id: string }[]>`select documento_apoyo_id::text as id from documentos_apoyo
        where carrera_id = ${careerId}::uuid and documento_apoyo_id = any(${[...ids]}::uuid[])`
      return rows.map((row) => row.id)
    },
    async openProposal(userId, careerId) {
      await prisma.$executeRaw`update mensajes_ia a set estado = ${PROPOSAL_FAILED}, codigo_error = 'vencida', completado_en = now()
        from sesiones_ia s
        where s.sesion_ia_id = a.sesion_ia_id and s.usuario_id = ${userId}::uuid and s.carrera_id = ${careerId}::uuid and s.cerrada_en is null
          and a.rol = 'asistente' and a.estado in (${PROPOSAL_PENDING}, ${PROPOSAL_RUNNING}) and a.creado_en < now() - make_interval(mins => ${STALE_MINUTES})`
      const [row] = await prisma.$queryRaw<{ id: string }[]>`select a.mensaje_ia_id::text as id from mensajes_ia a
          inner join sesiones_ia s on s.sesion_ia_id = a.sesion_ia_id
        where s.usuario_id = ${userId}::uuid and s.carrera_id = ${careerId}::uuid and s.cerrada_en is null
          and a.rol = 'asistente' and a.estado in (${PROPOSAL_PENDING}, ${PROPOSAL_RUNNING})
        limit 1`
      return row?.id ?? null
    },
    async create({ requestId, answerId, userId, careerId, input }) {
      await inTransaction(prisma, async (tx) => {
        const [session] = await tx.$queryRaw<{ id: string }[]>`insert into sesiones_ia (sesion_ia_id, usuario_id, carrera_id) values (gen_random_uuid(), ${userId}::uuid, ${careerId}::uuid)
          on conflict (usuario_id, carrera_id) where cerrada_en is null do update set actualizado_en = now()
          returning sesion_ia_id::text as id`
        await tx.$executeRaw`insert into mensajes_ia (mensaje_ia_id, sesion_ia_id, rol, estado, contenido_mensaje)
          values (${requestId}::uuid, ${session!.id}::uuid, 'usuario', ${PROPOSAL_DONE}, ${jsonbValue(JSON.stringify(requestContent(input)))})`
        await tx.$executeRaw`insert into mensajes_ia (mensaje_ia_id, sesion_ia_id, respuesta_a_id, rol, estado, contenido_mensaje)
          values (${answerId}::uuid, ${session!.id}::uuid, ${requestId}::uuid, 'asistente', ${PROPOSAL_PENDING}, '{}'::jsonb)`
      })
    },
    proposal: async (id) => recordOf((await proposalWhere(prisma, id, false))[0]),
    async documentTexts(careerId, ids) {
      if (ids.length === 0) return []
      return prisma.$queryRaw<DocumentText[]>`select d.documento_apoyo_id::text as id, d.titulo_documento as title,
          coalesce(string_agg(f.texto_fragmento, E'\n' order by f.pagina_fragmento, f.posicion_fragmento), '') as text
        from documentos_apoyo d
          left join fragmentos_documento_apoyo f on f.documento_apoyo_id = d.documento_apoyo_id and f.archivo_id = d.archivo_id
        where d.carrera_id = ${careerId}::uuid and d.documento_apoyo_id = any(${[...ids]}::uuid[])
        group by d.documento_apoyo_id, d.titulo_documento, d.subido_en
        order by d.subido_en`
    },
  }
}
