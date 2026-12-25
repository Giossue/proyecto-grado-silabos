import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch } from "../../prisma/sql"
import { createLogoStore } from "../shared/logoStore"
import { createTemplateStore } from "../shared/templateStore"
import type { DraftStartTx } from "./draftStart"
import { draftTx } from "./draftFieldStore"
import { syllabusDetailStoreOn } from "./syllabusDetailQueries"
import { keepVersions, previousAnswers, versionQueriesOn } from "./syllabusVersionStore"
import type { Executor } from "./teacherSyllabusQueries"

export function draftStartTx(executor: Executor): DraftStartTx {
  const { lockSyllabus, templateForm, storedAnswers, saveAnswers } = draftTx(executor)
  return {
    lockSyllabus,
    templateForm,
    storedAnswers,
    saveAnswers,
    detail: syllabusDetailStoreOn(executor),
    templateStore: createTemplateStore(executor),
    logos: createLogoStore(executor),
    previousAnswers: (syllabusId, userId) => previousAnswers(executor, syllabusId, userId),
    version: versionQueriesOn(executor).version,
    keepVersion: (syllabusId, reason, now, person) => keepVersions(executor, [syllabusId], reason, now, person),
    async start(syllabusId, now) {
      await executor.$executeRaw`update silabos set iniciado_en = ${fromEpoch(now)}, guardado_en = ${fromEpoch(now)}, version_borrador = 1
        where silabos.silabo_id = ${syllabusId}::uuid`
    },
    async copied(syllabusId, version, now, state) {
      await executor.$executeRaw`update silabos set estado_silabo = ${state}, iniciado_en = coalesce(silabos.iniciado_en, ${fromEpoch(now)}), guardado_en = ${fromEpoch(now)},
          version_borrador = ${version}
        where silabos.silabo_id = ${syllabusId}::uuid`
    },
  }
}

export function createDraftStartStore(prisma: PrismaService) {
  return {
    detail: syllabusDetailStoreOn(prisma),
    transaction: <T>(work: (tx: DraftStartTx) => Promise<T>): Promise<T> => inTransaction(prisma, (tx) => work(draftStartTx(tx))),
  }
}
