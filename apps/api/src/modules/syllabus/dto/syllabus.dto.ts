import { coordinationApprovalSchema, signatureSchema } from "@silabos/shared/schemas/signature"
import { changeRequestSchema, idempotencySchema, lockVersionSchema, restoreVersionSchema, submissionSchema, syllabusArchiveSchema, teacherAssistantRequestSchema } from "@silabos/shared/schemas/syllabus"
import { createZodDto } from "nestjs-zod"

export class ChangeRequestDto extends createZodDto(changeRequestSchema) {}
export class SignatureDto extends createZodDto(signatureSchema) {}
export class LockVersionDto extends createZodDto(lockVersionSchema) {}
export class RestoreVersionDto extends createZodDto(restoreVersionSchema) {}
export class CoordinationApprovalDto extends createZodDto(coordinationApprovalSchema) {}
export class SubmissionDto extends createZodDto(submissionSchema) {}
export class SyllabusArchiveDto extends createZodDto(syllabusArchiveSchema) {}
export class IdempotencyDto extends createZodDto(idempotencySchema) {}
export class TeacherAssistantRequestDto extends createZodDto(teacherAssistantRequestSchema()) {}
