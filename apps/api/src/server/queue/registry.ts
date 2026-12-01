import type { PrismaService } from "../../prisma/prisma.service"
import { supportDocumentTextJobOn } from "../academic/supportDocumentTextJob"
import { supportDocumentViewJobOn } from "../academic/supportDocumentViewJob"
import { answerTemplateAssistantJobOn } from "../ai/answerJobDefinition"
import { answerTeacherAssistantJobOn } from "../ai/teacherAnswerJobDefinition"
import { syllabusExportJobOn } from "../documents/syllabusExportJob"
import { sendMailJob } from "../mail/sendMailJob"
import type { AnyJobDefinition } from "./job"
import { platformSmokeJobOn } from "./jobs/platformSmoke"

export function registeredJobsOn(prisma: PrismaService): readonly AnyJobDefinition[] {
  return [platformSmokeJobOn(prisma), sendMailJob, syllabusExportJobOn(prisma), supportDocumentViewJobOn(prisma), supportDocumentTextJobOn(prisma), answerTemplateAssistantJobOn(prisma), answerTeacherAssistantJobOn(prisma)] as unknown as AnyJobDefinition[]
}
