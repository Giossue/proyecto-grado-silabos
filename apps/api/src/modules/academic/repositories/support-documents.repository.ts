import { Inject, Injectable } from "@nestjs/common"
import type { Prisma } from "../../../generated/prisma/client"
import { inTransactionAfterCommit } from "../../../prisma/db"
import { PrismaService } from "../../../prisma/prisma.service"
import { INDEXED } from "../../../server/academic/supportDocumentOutlineStore"
import type { SupportDocumentEntry, SupportDocumentRepository, SupportDocumentType } from "../../../server/academic/supportDocuments"
import type { SupportDocumentTypeStore } from "../../../server/academic/supportDocumentTypes"
import type { ReadableDocument, SupportDocumentTx, SupportDocumentWriteStore } from "../../../server/academic/supportDocumentWrites"
import { insertStoredObject } from "../../../server/academic/supportDocumentWriteStore"
import { AcademicStructurePrismaRepository } from "./academic-structure.repository"
import { epochDate } from "./prisma-values"

type Runner = Prisma.TransactionClient

type EntryRow = SupportDocumentType & { documentId: string | null; originalId: string; fileName: string; size: number; indexed: boolean; uploadedAt: string }

type TypeRow = { tipo_documento_apoyo_id: string; nombre_tipo: string; indicacion_tipo: string | null; tipo_institucional: boolean }

const typeOf = (row: TypeRow): SupportDocumentType => ({ id: row.tipo_documento_apoyo_id, name: row.nombre_tipo, hint: row.indicacion_tipo, institutional: row.tipo_institucional })

const columnsOf = ({ name, hint, institutional }: SupportDocumentType) => ({ nombre_tipo: name, indicacion_tipo: hint, tipo_institucional: institutional })

function writeTx(runner: Runner): SupportDocumentTx {
  return {
    async lockType(id) {
      const [row] = await runner.$queryRaw<TypeRow[]>`select tipo_documento_apoyo_id::text as tipo_documento_apoyo_id, nombre_tipo, indicacion_tipo, tipo_institucional
        from tipos_documento_apoyo where tipo_documento_apoyo_id = ${id}::uuid limit 1 for update`
      return row ? typeOf(row) : null
    },
    async insertType(type) {
      await runner.tipos_documento_apoyo.create({ data: { tipo_documento_apoyo_id: type.id, ...columnsOf(type) } })
    },
    async updateType(type) {
      await runner.tipos_documento_apoyo.updateMany({ where: { tipo_documento_apoyo_id: type.id }, data: columnsOf(type) })
    },
    async deleteType(id) {
      await runner.tipos_documento_apoyo.deleteMany({ where: { tipo_documento_apoyo_id: id } })
    },
    typeDocuments: (typeId) => runner.$queryRaw`select documento_apoyo_id::text as id, archivo_id::text as "objectId"
        from documentos_apoyo where tipo_documento_apoyo_id = ${typeId}::uuid order by documento_apoyo_id for update`,
    async lockDocument(typeId, careerId) {
      const [row] = await runner.$queryRaw<{ id: string; objectId: string }[]>`select documento_apoyo_id::text as id, archivo_id::text as "objectId"
        from documentos_apoyo where tipo_documento_apoyo_id = ${typeId}::uuid and carrera_id is not distinct from ${careerId}::uuid limit 1 for update`
      return row ?? null
    },
    insertObject: (row) => insertStoredObject(runner, row),
    async insertDocument(row) {
      await runner.documentos_apoyo.create({
        data: {
          documento_apoyo_id: row.id,
          tipo_documento_apoyo_id: row.typeId,
          carrera_id: row.careerId,
          archivo_id: row.objectId,
          subido_por: row.uploadedBy,
          subido_en: epochDate(row.uploadedAt),
        },
      })
    },
    async replaceFile(id, upload) {
      await runner.documentos_apoyo.updateMany({ where: { documento_apoyo_id: id }, data: { archivo_id: upload.objectId, subido_por: upload.uploadedBy, subido_en: epochDate(upload.uploadedAt) } })
    },
    async deleteDocuments(ids) {
      await runner.documentos_apoyo.deleteMany({ where: { documento_apoyo_id: { in: ids } } })
    },
    async objects(ids) {
      const rows = await runner.archivos.findMany({ where: { archivo_id: { in: ids } }, select: { disco: true, ruta_archivo: true } })
      return rows.map((row) => ({ disk: row.disco, path: row.ruta_archivo }))
    },
    async deleteObjects(ids) {
      await runner.archivos.deleteMany({ where: { archivo_id: { in: ids } } })
    },
  }
}

@Injectable()
export class SupportDocumentsPrismaRepository implements SupportDocumentRepository, SupportDocumentWriteStore, SupportDocumentTypeStore {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AcademicStructurePrismaRepository) private readonly structure: AcademicStructurePrismaRepository,
  ) {}

  async careerActive(careerId: string): Promise<boolean> {
    return (await this.structure.activeCareer(careerId)) !== null
  }

  async entries(careerId: string | null): Promise<SupportDocumentEntry[]> {
    const rows = await this.prisma.$queryRaw<EntryRow[]>`select tipo.tipo_documento_apoyo_id::text as id, tipo.nombre_tipo as name, tipo.indicacion_tipo as hint,
        tipo.tipo_institucional as institutional, documento.documento_apoyo_id::text as "documentId", documento.archivo_id::text as "originalId",
        archivo.nombre_archivo as "fileName", archivo.tamano_bytes::float8 as size, ${INDEXED} as indexed,
        to_char(documento.subido_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"') as "uploadedAt"
      from tipos_documento_apoyo tipo
        left join documentos_apoyo documento on documento.tipo_documento_apoyo_id = tipo.tipo_documento_apoyo_id and (documento.carrera_id is null or documento.carrera_id = ${careerId}::uuid)
        left join archivos archivo on archivo.archivo_id = documento.archivo_id
      order by tipo.creado_en asc, tipo.tipo_documento_apoyo_id asc`
    return rows.map(({ documentId, originalId, fileName, size, indexed, uploadedAt, ...type }) => ({
      type,
      document: documentId === null ? null : { id: documentId, originalId, indexed, fileName, size: Number(size), uploadedAt },
    }))
  }

  async filesByType(): Promise<{ careers: number; uploaded: Map<string, { careers: number; files: number }> }> {
    const [careers, rows] = await Promise.all([
      this.prisma.carreras.count({ where: { carrera_activa: true } }),
      this.prisma.$queryRaw<{ id: string; careers: number; files: number }[]>`select documento.tipo_documento_apoyo_id::text as id,
          (count(*) filter (where carrera.carrera_activa))::int as careers, count(*)::int as files
        from documentos_apoyo documento inner join carreras carrera on carrera.carrera_id = documento.carrera_id
        group by 1`,
    ])
    return { careers, uploaded: new Map(rows.map(({ id, ...counted }) => [id, counted])) }
  }

  async type(id: string): Promise<SupportDocumentType | null> {
    const row = await this.prisma.tipos_documento_apoyo.findUnique({ where: { tipo_documento_apoyo_id: id } })
    return row ? typeOf(row) : null
  }

  async typeNameTaken(name: string, exceptId: string | null): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`select tipo_documento_apoyo_id::text as id from tipos_documento_apoyo where lower(nombre_tipo) = lower(${name}) limit 1`
    return rows.some(({ id }) => id !== exceptId)
  }

  async careerNames(careerId: string): Promise<{ faculty: string; career: string }> {
    const row = await this.prisma.carreras.findFirst({ where: { carrera_id: careerId }, select: { nombre_carrera: true, facultades: { select: { nombre_facultad: true } } } })
    return { faculty: row?.facultades?.nombre_facultad ?? "", career: row?.nombre_carrera ?? "" }
  }

  async readable(id: string): Promise<ReadableDocument | null> {
    const [state] = await this.prisma.$queryRaw<{ indexed: boolean }[]>`select ${INDEXED} as indexed from documentos_apoyo documento where documento.documento_apoyo_id = ${id}::uuid`
    const row = await this.prisma.documentos_apoyo.findFirst({
      where: { documento_apoyo_id: id },
      select: {
        documento_apoyo_id: true,
        archivo_id: true,
        carrera_id: true,
        tipos_documento_apoyo: { select: { nombre_tipo: true } },
        archivos: { select: { disco: true, ruta_archivo: true, nombre_archivo: true, tipo_archivo: true } },
      },
    })
    if (!row) return null
    const { disco: disk, ruta_archivo: path, nombre_archivo: name, tipo_archivo: mime } = row.archivos
    return { id: row.documento_apoyo_id, careerId: row.carrera_id, title: row.tipos_documento_apoyo.nombre_tipo, originalId: row.archivo_id, indexed: state?.indexed ?? false, file: { disk, path, name, mime } }
  }

  transaction<T>(work: (tx: SupportDocumentTx, afterCommit: (callback: () => unknown) => void) => Promise<T>): Promise<T> {
    return inTransactionAfterCommit(this.prisma, (runner, afterCommit) => work(writeTx(runner), afterCommit))
  }
}
