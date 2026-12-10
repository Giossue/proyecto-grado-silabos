import { lockVersionSchema } from "@silabos/shared/schemas/syllabus"
import { createZodDto } from "nestjs-zod"
import { z } from "zod"

export const teacherAnswerBody = lockVersionSchema.extend({
  valor: z.unknown().describe("Respuesta según el tipo de la pregunta. Una respuesta vacía quita la clave."),
})

export class TeacherAnswerDto extends createZodDto(teacherAnswerBody) {}
