import { snapshotSourceOn } from "../documents/syllabusSnapshotStore"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { createTemplateStore } from "../shared/templateStore"
import { wordVariablesOn } from "../shared/wordVariables"
import type { DraftValidationStore, DraftValidationTx } from "./draftValidation"
import { draftTx, identificationSource, syllabusFacts } from "./draftFieldStore"
import { answeredDocuments } from "./teacherAnswersStore"
import type { Executor } from "./teacherSyllabusQueries"

function validationTx(executor: Executor): DraftValidationTx {
  const { lockSyllabus, templateForm, storedAnswers } = draftTx(executor)
  return {
    lockSyllabus,
    templateStore: createTemplateStore(executor),
    values: (id) => answeredDocuments({ templateForm, storedAnswers }, id),
    identification: (id) => identificationSource(executor, id),
    deliveryDate: (id) => snapshotSourceOn(executor).deliveryDate?.(id) ?? Promise.resolve(null),
    wordVariables: () => wordVariablesOn(executor),
  }
}

export function draftValidationStoreOn(executor: Executor, transaction: <T>(work: (tx: DraftValidationTx) => Promise<T>) => Promise<T>): DraftValidationStore {
  return { syllabus: (id, userId) => syllabusFacts(executor, id, userId), transaction }
}

export function createDraftValidationStore(prisma: PrismaService): DraftValidationStore {
  return draftValidationStoreOn(prisma, (work) => inTransaction(prisma, (tx) => work(validationTx(tx))))
}

export { validationTx }
