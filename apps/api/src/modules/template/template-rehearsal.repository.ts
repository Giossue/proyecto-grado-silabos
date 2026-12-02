import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import { phpJsonDecode } from "../../server/configuration/phpValues"
import type { RehearsalReads, RehearsalStore } from "../../server/configuration/templateRehearsal"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { sqlState } from "../../prisma/errors"
import { createTemplateStore, loadTemplate } from "../../server/shared/templateStore"
import { allowedAiKeysOn } from "../../server/ai/readPermissionStore"
import { liveStateOn } from "./template-provision.repository"

const TIMEOUT_STATES = ["57014", "55P03"]
const LOCK_TIMEOUT = "2s"
const STATEMENT_TIMEOUT = "20s"

class RolledBack extends Error {
  constructor(readonly value: unknown) {
    super("rolled back")
  }
}

export function rehearsalReadsOn(db: Db): RehearsalReads {
  return {
    async lockTemplate(templateId) {
      await db.$queryRaw`select plantilla_id::text as id from plantilla_silabo where plantilla_id = ${templateId}::uuid limit 1 for update`
    },
    currentTemplate: () => loadTemplate(db),
    async storedState(templateId) {
      const live = await liveStateOn(db, templateId)
      return { readable: await allowedAiKeysOn(db, templateId), blocks: live.blocks, fields: live.fields }
    },
    async syllabi(processId) {
      const found = await db.silabos.findMany({
        where: {
          OR: [{ estado_silabo: { not: "sin_iniciar" } }, { iniciado_en: { not: null } }],
          convocatorias_carreras: { convocatoria_universidad_id: processId, estado_convocatoria_carrera: "abierto" },
        },
        select: { silabo_id: true, estado_silabo: true, paralelos: { select: { asignatura_id: true } }, convocatorias_carreras: { select: { carreras: { select: { nombre_carrera: true } } } } },
        orderBy: { silabo_id: "asc" },
      })
      return found.map((row) => ({ id: row.silabo_id, state: row.estado_silabo, subjectId: row.paralelos.asignatura_id, career: row.convocatorias_carreras.carreras.nombre_carrera }))
    },
    async syllabusValues(syllabusId) {
      const found = await db.$queryRaw<{ fieldId: string; value: string | null }[]>`
        select definicion_campo_id::text as "fieldId", valor_campo::text as value from valores_campo where silabo_id = ${syllabusId}::uuid`
      return found.map((row) => ({ fieldId: row.fieldId, value: phpJsonDecode(row.value) }))
    },
    async fieldKeys(fieldIds) {
      if (fieldIds.length === 0) return new Map()
      const found = await db.definiciones_campo.findMany({
        where: { definicion_campo_id: { in: fieldIds } },
        select: { definicion_campo_id: true, campos_plantilla: { select: { clave_campo_plantilla: true } } },
      })
      return new Map(found.map((row) => [row.definicion_campo_id, row.campos_plantilla.clave_campo_plantilla]))
    },
    store: createTemplateStore(db),
  }
}

@Injectable()
export class TemplateRehearsalRepository implements RehearsalStore {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async pausedProcess(): Promise<string | null> {
    const row = await this.prisma.convocatorias_universidad.findFirst({ where: { estado_convocatoria_universidad: "pausado" }, select: { convocatoria_universidad_id: true } })
    return row?.convocatoria_universidad_id ?? null
  }

  async rehearse<T>(work: (reads: RehearsalReads) => Promise<T>): Promise<T | null> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`select set_config('lock_timeout', ${LOCK_TIMEOUT}, true) as lock_timeout, set_config('statement_timeout', ${STATEMENT_TIMEOUT}, true) as statement_timeout`
        throw new RolledBack(await work(rehearsalReadsOn(tx)))
      }, TRANSACTION_OPTIONS)
    } catch (error) {
      if (error instanceof RolledBack) return error.value as T
      if (TIMEOUT_STATES.includes(sqlState(error) ?? "")) return null
      throw error
    }
    return null
  }
}
