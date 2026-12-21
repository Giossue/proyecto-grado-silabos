import type { PrismaService } from "../../prisma/prisma.service"
import { supportDocumentOutlineJobOn } from "../academic/supportDocumentOutlineJob"
import { supportDocumentTextJobOn } from "../academic/supportDocumentTextJob"
import { supportDocumentVectorJobOn } from "../academic/supportDocumentVectorJob"
import { supportDocumentViewJobOn } from "../academic/supportDocumentViewJob"
import { answerTeacherAssistantJobOn } from "../ai/teacherAnswerJobDefinition"
import { syllabusExportJobOn } from "../documents/syllabusExportJob"
import { sendMailJob } from "../mail/sendMailJob"
import type { AnyJobDefinition } from "./job"
import { platformSmokeJobOn } from "./jobs/platformSmoke"

export function registeredJobsOn(prisma: PrismaService): readonly AnyJobDefinition[] {
  return [platformSmokeJobOn(prisma), sendMailJob, syllabusExportJobOn(prisma), supportDocumentViewJobOn(prisma), supportDocumentTextJobOn(prisma), supportDocumentOutlineJobOn(prisma), supportDocumentVectorJobOn(prisma), answerTeacherAssistantJobOn(prisma)] as unknown as AnyJobDefinition[]
}
