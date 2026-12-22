import { Controller, Get, Inject, Param, Req } from "@nestjs/common"
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiProduces, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger"
import { MessageDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import { PrismaService } from "../../prisma/prisma.service"
import { defaultPublicSyllabiDeps, publicCareerSyllabi, publicCareers, publicSyllabusFile } from "../../server/syllabus/publicSyllabi"
import { respond } from "./queued-response"

@ApiTags("Consulta pública de sílabos")
@ApiTooManyRequestsResponse({ description: "Demasiadas peticiones desde la misma dirección.", type: MessageDto })
@Controller("public/syllabi")
export class PublicSyllabiController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("careers")
  @ApiOperation({ summary: "Sin sesión: período que se consulta y carreras con sílabos aprobados." })
  @ApiOkResponse({ description: "Período y carreras." })
  careers(@Req() request: ApiRequest) {
    return respond(request, (web) => publicCareers(web, defaultPublicSyllabiDeps(this.prisma)))
  }

  @Get("careers/:career")
  @ApiOperation({ summary: "Sin sesión: sílabos aprobados de una carrera en el período." })
  @ApiParam({ name: "career", format: "uuid" })
  @ApiOkResponse({ description: "Carrera y sus sílabos aprobados." })
  @ApiNotFoundResponse({ description: "La carrera no tiene sílabos aprobados.", type: MessageDto })
  syllabi(@Req() request: ApiRequest, @Param("career") career: string) {
    return respond(request, (web) => publicCareerSyllabi(web, career, defaultPublicSyllabiDeps(this.prisma)))
  }

  @Get(":syllabus/pdf")
  @ApiOperation({ summary: "Sin sesión: PDF firmado de un sílabo aprobado del período." })
  @ApiParam({ name: "syllabus", format: "uuid" })
  @ApiProduces("application/pdf")
  @ApiOkResponse({ description: "PDF del sílabo aprobado." })
  @ApiNotFoundResponse({ description: "El sílabo no está disponible.", type: MessageDto })
  file(@Req() request: ApiRequest, @Param("syllabus") syllabus: string) {
    return respond(request, (web) => publicSyllabusFile(web, syllabus, defaultPublicSyllabiDeps(this.prisma)))
  }
}
