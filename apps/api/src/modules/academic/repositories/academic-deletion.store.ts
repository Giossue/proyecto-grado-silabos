import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../../prisma/prisma.service"
import { deletionTx, type AcademicDeletionStore, type DeletionTx } from "../../../server/academic/deletions"
import { inTransaction } from "../../../prisma/db"
import { notificationScope } from "../../../server/notifications/queries"
import { withAfterCommit } from "../../../server/queue/afterCommit"
import { systemNow } from "../../../server/shared/clock"
import { InProgressWork } from "../../../server/syllabus/inProgressWork"
import { AcademicStructurePrismaRepository } from "./academic-structure.repository"

@Injectable()
export class AcademicDeletionPrismaStore implements AcademicDeletionStore {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AcademicStructurePrismaRepository) private readonly structure: AcademicStructurePrismaRepository,
  ) {}

  async careerActive(careerId: string): Promise<boolean> {
    return (await this.structure.activeCareer(careerId)) !== null
  }

  transaction<T>(work: (tx: DeletionTx) => Promise<T>): Promise<T> {
    return withAfterCommit((afterCommit) =>
      inTransaction(this.prisma, (tx) => {
        const progress = new InProgressWork(tx, afterCommit, notificationScope(tx, afterCommit, systemNow()))
        return work({ ...deletionTx(tx), notifyTeacherLeaving: (assignmentId) => progress.notifyTeacherLeaving(assignmentId) })
      }),
    )
  }
}
