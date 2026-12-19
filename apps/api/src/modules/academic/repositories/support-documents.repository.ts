import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../../prisma/prisma.service"
import type { SupportDocumentRecord, SupportDocumentRepository } from "../../../server/academic/supportDocuments"
import type { ReadableDocument, SupportDocumentTx, SupportDocumentWriteStore } from "../../../server/academic/supportDocumentWrites"
import { insertStoredObject } from "../../../server/academic/supportDocumentWriteStore"
import type { Prisma } from "../../../generated/prisma/client"
import { inTransactionAfterCommit } from "../../../prisma/db"
import { AcademicStructurePrismaRepository } from "./academic-structure.repository"
import { epochDate } from "./prisma-values"

type Runner = Prisma.TransactionClient

type DocumentRow = { id: string; title: string; size: string; view: string; uploaded_at: string; ai_readable: boolean }

function writeTx(runner: Runner): SupportDocumentTx {
  return {
    insertObject: (row) => insertStoredObject(runner, row),
    async insertDocument(row) {
      await runner.documentos_apoyo.create({
        data: {
          documento_apoyo_id: row.id,
          carrera_id: row.careerId,
          titulo_documento: row.title,
          archivo_id: row.objectId,
          archivo_vista_id: row.previewId,
          estado_vista: row.view,
          subido_por: row.uploadedBy,
          subido_en: epochDate(row.uploadedAt),
        },
      })
    },
    async lockDocument(id) {
      const [row] = await runner.$queryRaw<{ id: string; careerId: string; objectId: string; previewId: string | null }[]>`select documento_apoyo_id::text as "id",
          carrera_id::text as "careerId", archivo_id::text as "objectId", archivo_vista_id::text as "previewId"
        from documentos_apoyo where documento_apoyo_id = ${id}::uuid limit 1 for update`
      return row ?? null
    },
    async objects(ids) {
      if (ids.length === 0) return []
      const rows = await runner.archivos.findMany({ where: { archivo_id: { in: ids } }, select: { disco: true, ruta_archivo: true } })
      return rows.map((row) => ({ disk: row.disco, path: row.ruta_archivo }))
    },
    async updateDocument(id, changes) {
      await runner.documentos_apoyo.update({
        where: { documento_apoyo_id: id },
        data: {
          titulo_documento: changes.title,
          subido_por: changes.uploadedBy,
          subido_en: epochDate(changes.uploadedAt),
          ...(changes.file === undefined ? {} : { archivo_id: changes.file.objectId, archivo_vista_id: changes.file.previewId, estado_vista: changes.file.view }),
        },
      })
    },
    async setAiReading(id, readable) {
      await runner.documentos_apoyo.update({ where: { documento_apoyo_id: id }, data: { lectura_ia_activa: readable } })
    },
    async deleteDocument(id) {
      await runner.documentos_apoyo.deleteMany({ where: { documento_apoyo_id: id } })
    },
    async deleteObjects(ids) {
      if (ids.length > 0) await runner.archivos.deleteMany({ where: { archivo_id: { in: ids } } })
    },
  }
}

@Injectable()
export class SupportDocumentsPrismaRepository implements SupportDocumentRepository, SupportDocumentWriteStore {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AcademicStructurePrismaRepository) private readonly structure: AcademicStructurePrismaRepository,
  ) {}

  async careerActive(careerId: string): Promise<boolean> {
    return (await this.structure.activeCareer(careerId)) !== null
  }

  async forCareer(careerId: string): Promise<SupportDocumentRecord[]> {
    const found = await this.prisma.$queryRaw<DocumentRow[]>`select documento.documento_apoyo_id::text as id, documento.titulo_documento as title,
        archivo.tamano_bytes::text as size, documento.estado_vista as view,
        to_char(documento.subido_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"') as uploaded_at, documento.lectura_ia_activa as ai_readable
      from documentos_apoyo documento
      inner join archivos archivo on archivo.archivo_id = documento.archivo_id
      where documento.carrera_id = ${careerId}::uuid
      order by documento.subido_en desc, documento.titulo_documento asc`
    return found.map((row) => ({ id: row.id, title: row.title, size: Number(row.size), view: row.view, uploadedAt: row.uploaded_at, aiReadable: row.ai_readable }))
  }

  async documentCareer(id: string): Promise<string | null> {
    const row = await this.prisma.documentos_apoyo.findFirst({ where: { documento_apoyo_id: id }, select: { carrera_id: true } })
    return row?.carrera_id ?? null
  }

  async careerNames(careerId: string): Promise<{ faculty: string; career: string }> {
    const row = await this.prisma.carreras.findFirst({ where: { carrera_id: careerId }, select: { nombre_carrera: true, facultades: { select: { nombre_facultad: true } } } })
    return { faculty: row?.facultades?.nombre_facultad ?? "", career: row?.nombre_carrera ?? "" }
  }

  async documentFolder(id: string): Promise<string | null> {
    const row = await this.prisma.documentos_apoyo.findFirst({ where: { documento_apoyo_id: id }, select: { archivos_documentos_apoyo_archivo_idToarchivos: { select: { ruta_archivo: true } } } })
    const stored = row?.archivos_documentos_apoyo_archivo_idToarchivos?.ruta_archivo
    return stored === undefined ? null : stored.slice(0, stored.lastIndexOf("/"))
  }

  async storedPaths(prefix: string): Promise<string[]> {
    const rows = await this.prisma.archivos.findMany({ where: { ruta_archivo: { startsWith: prefix } }, select: { ruta_archivo: true } })
    return rows.map((row) => row.ruta_archivo)
  }

  async readable(id: string): Promise<ReadableDocument | null> {
    const row = await this.prisma.documentos_apoyo.findFirst({
      where: { documento_apoyo_id: id },
      select: {
        documento_apoyo_id: true,
        carrera_id: true,
        titulo_documento: true,
        estado_vista: true,
        archivos_documentos_apoyo_archivo_vista_idToarchivos: { select: { disco: true, ruta_archivo: true } },
        archivos_documentos_apoyo_archivo_idToarchivos: { select: { disco: true, ruta_archivo: true, nombre_archivo: true, tipo_archivo: true } },
      },
    })
    if (!row) return null
    const preview = row.archivos_documentos_apoyo_archivo_vista_idToarchivos
    const original = row.archivos_documentos_apoyo_archivo_idToarchivos
    return {
      id: row.documento_apoyo_id,
      careerId: row.carrera_id,
      title: row.titulo_documento,
      view: row.estado_vista,
      preview: preview ? { disk: preview.disco, path: preview.ruta_archivo } : null,
      original: { disk: original.disco, path: original.ruta_archivo, name: original.nombre_archivo, mime: original.tipo_archivo },
    }
  }

  transaction<T>(work: (tx: SupportDocumentTx, afterCommit: (callback: () => unknown) => void) => Promise<T>): Promise<T> {
    return inTransactionAfterCommit(this.prisma, (runner, afterCommit) => work(writeTx(runner), afterCommit))
  }
}
