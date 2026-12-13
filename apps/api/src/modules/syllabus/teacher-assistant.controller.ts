import { Controller, Delete, Get, Inject, Post, Req } from "@nestjs/common"
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { CurrentSession, Preloaded } from "../../common/decorators/current-session.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import {
  sendTeacherAssistantMessageFor,
  showTeacherAssistantFor,
  startNewTeacherAssistantChatFor,
  type TeacherAssistantRouteDeps,
} from "../../server/ai/teacherAssistantRoutes"
import type { AppSession } from "../../server/auth/types"
import type { DraftSyllabus } from "../../server/syllabus/draftField"
import { TeacherAssistantRequestDto } from "./dto/syllabus.dto"
import { respond } from "./queued-response"
import { TeacherAssistantPreloader } from "./syllabus.preloaders"
import { TEACHER_ASSISTANT_DEPS } from "./syllabus.tokens"

const PRELOADED = { verified: true, activeRole: "required", preload: TeacherAssistantPreloader } as const
const MISSING = { description: "El sílabo no existe.", type: MessageDto }
const REFUSED = { description: "El asistente no está disponible o los datos no son válidos.", type: ValidationErrorDto }

@ApiTags("Asistente del docente")
@Controller("teacher/syllabi/:syllabus/assistant")
export class TeacherAssistantController {
  constructor(@Inject(TEACHER_ASSISTANT_DEPS) private readonly deps: TeacherAssistantRouteDeps) {}

  @Get()
  @Authenticated(PRELOADED)
  @ApiParam({ name: "syllabus", format: "uuid" })
  @ApiOkResponse({
    description:
      "Si el asistente está disponible y, en ese caso, la conversación vigente del docente; cada respuesta es texto en Markdown sencillo y trae en `sources` las páginas de internet que citó con [n] (número, título, dirección, sitio y resumen). Mientras se prepara, `progress` lista en orden las herramientas que ya usó (`leer_campos`, `leer_malla`, `buscar_en_documentos`, `ver_indice_documento`, `leer_paginas_documento`, `buscar_en_internet`, `leer_pagina`).",
  })
  @ApiNotFoundResponse(MISSING)
  show(@Req() request: ApiRequest, @CurrentSession() session: AppSession, @Preloaded() syllabus: DraftSyllabus) {
    return respond(request, () => showTeacherAssistantFor({ session, syllabus }, this.deps))
  }

  @Delete()
  @Authenticated(PRELOADED)
  @ApiParam({ name: "syllabus", format: "uuid" })
  @ApiOkResponse({ description: "Cierra la conversación vigente y empieza un chat nuevo; el siguiente pedido abre otra.", type: MessageDto })
  @ApiNotFoundResponse(MISSING)
  @ApiUnprocessableEntityResponse(REFUSED)
  newChat(@Req() request: ApiRequest, @CurrentSession() session: AppSession, @Preloaded() syllabus: DraftSyllabus) {
    return respond(request, () => startNewTeacherAssistantChatFor({ session, syllabus }, this.deps))
  }

  @Post("messages")
  @Authenticated(PRELOADED)
  @ApiParam({ name: "syllabus", format: "uuid" })
  @ApiBody({ type: TeacherAssistantRequestDto })
  @ApiAcceptedResponse({ description: "Registra el pedido y encola la respuesta en la cola «ia»." })
  @ApiNotFoundResponse(MISSING)
  @ApiUnprocessableEntityResponse(REFUSED)
  @ApiServiceUnavailableResponse({ description: "La cola no aceptó el pedido.", type: MessageDto })
  send(@Req() request: ApiRequest, @CurrentSession() session: AppSession, @Preloaded() syllabus: DraftSyllabus) {
    return respond(request, (web) => sendTeacherAssistantMessageFor(web, { session, syllabus }, this.deps))
  }
}
