import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { rowsOf } from "../syllabus/teacherSyllabusQueries"
import type { PrismaService } from "../../prisma/prisma.service"
import { createLogoStore } from "../shared/logoStore"
import { loadTemplate } from "../shared/templateStore"
import { identificationSource } from "../syllabus/draftFieldStore"
import { syllabusDetailStoreOn } from "../syllabus/syllabusDetailQueries"
import type { SnapshotSource } from "./syllabusSnapshot"

export function snapshotSourceOn(executor: Db): SnapshotSource {
  const detail = syllabusDetailStoreOn(executor)
  return {
    template: () => loadTemplate(executor),
    values: (syllabusId) => detail.values(syllabusId),
    identification: (syllabusId) => identificationSource(executor, syllabusId),
    archivedFields: (syllabusId) => detail.archivedFields(syllabusId),
    async deliveryDate(syllabusId) {
      const [row] = await rowsOf<{ date: string | null }>(
        executor,
        Prisma.sql`select to_char(fecha_entrega, 'YYYY-MM-DD') as date from silabos where silabo_id = ${syllabusId}::uuid`,
      )
      return row?.date ?? null
    },
    logos: createLogoStore(executor),
  }
}

export function createSnapshotSource(prisma: PrismaService): SnapshotSource {
  return snapshotSourceOn(prisma)
}
