import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import type { RehearsalReads, RehearsalStore } from "../../server/configuration/templateRehearsal"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { sqlState } from "../../prisma/errors"
import { impactSyllabi, openConvocationsOf, systemDataOn } from "../../server/syllabus/templateImpact"
import { answersTxOn } from "../../server/syllabus/teacherAnswersStore"

const TIMEOUT_STATES = ["57014", "55P03"]
const LOCK_TIMEOUT = "2s"
const STATEMENT_TIMEOUT = "20s"

class RolledBack extends Error {
  constructor(readonly value: unknown) {
    super("rolled back")
  }
}

export function rehearsalReadsOn(db: Db): RehearsalReads {
  const { templateForm, storedAnswers } = answersTxOn(db)
  return {
    templateForm,
    storedAnswers,
    systemData: systemDataOn(db),
    async syllabi(processId) {
      const found = await impactSyllabi(db, openConvocationsOf(processId), false)
      return found.map((row) => ({ id: row.id, state: row.state, career: row.career }))
    },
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
