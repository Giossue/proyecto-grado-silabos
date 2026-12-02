import { coordinationApprovalSchema, signatureSchema } from "@silabos/shared/schemas/signature"
import { changeRequestSchema, convocationSchema, deliveryDateSchema, draftFieldSchema, idempotencySchema, lockVersionSchema, submissionSchema, teacherAssistantRequestSchema } from "@silabos/shared/schemas/syllabus"
import { createZodDto } from "nestjs-zod"

export class ConvocationDto extends createZodDto(convocationSchema()) {}
export class ChangeRequestDto extends createZodDto(changeRequestSchema) {}
export class SignatureDto extends createZodDto(signatureSchema) {}
export class LockVersionDto extends createZodDto(lockVersionSchema) {}
export class DeliveryDateDto extends createZodDto(deliveryDateSchema) {}
export class CoordinationApprovalDto extends createZodDto(coordinationApprovalSchema) {}
export class DraftFieldDto extends createZodDto(draftFieldSchema) {}
export class SubmissionDto extends createZodDto(submissionSchema) {}
export class IdempotencyDto extends createZodDto(idempotencySchema) {}
export class TeacherAssistantRequestDto extends createZodDto(teacherAssistantRequestSchema()) {}
