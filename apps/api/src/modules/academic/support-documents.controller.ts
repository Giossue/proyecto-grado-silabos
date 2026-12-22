import { Controller, Delete, Get, Inject, Param, Patch, Post, Req } from "@nestjs/common"
import { ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiTooManyRequestsResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import type { WebReply } from "../../common/http/web-reply"
import { coordinationSupportDocuments } from "../../server/academic/supportDocuments"
import { destroySupportDocument, downloadSupportDocument, setSupportDocumentAiReading, storeSupportDocument, updateSupportDocument, viewSupportDocument } from "../../server/academic/supportDocumentWrites"
import { handled, SessionInHandler } from "./academic-handler"
import { AcademicDeps } from "./academic-deps"

const CAREER = { name: "career", format: "uuid", description: "Carrera sobre la que trabaja el administrador." }
const DOCUMENT = { name: "document", format: "uuid" }
const UPLOAD = { schema: { type: "object", properties: { title: { type: "string", maxLength: 180 }, file: { type: "string", format: "binary" } } } }

@ApiTags("Documentos de apoyo")
@SessionInHandler()
@Controller()
export class SupportDocumentsController {
  constructor(@Inject(AcademicDeps) private readonly deps: AcademicDeps) {}

  @Get("coordination/support-documents")
  @ApiOperation({ summary: "Documentos de apoyo de la carrera." })
  list(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => coordinationSupportDocuments(web, this.deps.supportDocuments()))
  }

  @Post("coordination/support-documents")
  @ApiOperation({ summary: "Sube un documento de apoyo (20 por minuto) y encola su vista PDF." })
  @ApiConsumes("multipart/form-data")
  @ApiBody(UPLOAD)
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  @ApiTooManyRequestsResponse({ description: "Más de 20 subidas por minuto.", type: MessageDto })
  upload(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => storeSupportDocument(web, this.deps.supportDocumentWrites()))
  }

  @Post("coordination/support-documents/:document")
  @ApiOperation({ summary: "Cambia el nombre del documento y, si se envía, reemplaza su archivo (20 por minuto)." })
  @ApiParam({ name: "document", format: "uuid" })
  @ApiConsumes("multipart/form-data")
  @ApiBody(UPLOAD)
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  @ApiTooManyRequestsResponse({ description: "Más de 20 subidas por minuto.", type: MessageDto })
  update(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => updateSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }

  @Patch("coordination/support-documents/:document/ai-reading")
  @ApiOperation({ summary: "Decide si el asistente del docente lee el documento.", description: "Cuerpo JSON { ai_readable: true | false }. Apagado, el asistente no ve su título ni busca en su texto." })
  @ApiParam({ name: "document", format: "uuid" })
  @ApiBody({ schema: { type: "object", required: ["ai_readable"], properties: { ai_readable: { type: "boolean" } } } })
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  aiReading(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => setSupportDocumentAiReading(web, document, this.deps.supportDocumentWrites()))
  }

  @Delete("coordination/support-documents/:document")
  @ApiOperation({ summary: "Elimina el documento y sus archivos." })
  @ApiParam({ name: "document", format: "uuid" })
  remove(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => destroySupportDocument(web, document, this.deps.supportDocumentWrites()))
  }

  @Get("admin/careers/:career/support-documents")
  @ApiOperation({ summary: "Documentos de apoyo de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  adminList(@Req() request: ApiRequest, @Param("career") career: string): Promise<WebReply> {
    return handled(request, (web) => coordinationSupportDocuments(web, this.deps.supportDocuments(), career))
  }

  @Post("admin/careers/:career/support-documents")
  @ApiOperation({ summary: "Sube un documento de apoyo a la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiConsumes("multipart/form-data")
  @ApiBody(UPLOAD)
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  @ApiTooManyRequestsResponse({ description: "Más de 20 subidas por minuto.", type: MessageDto })
  adminUpload(@Req() request: ApiRequest, @Param("career") career: string): Promise<WebReply> {
    return handled(request, (web) => storeSupportDocument(web, this.deps.supportDocumentWrites(), career))
  }

  @Post("admin/careers/:career/support-documents/:document")
  @ApiOperation({ summary: "Actualiza un documento de apoyo de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(DOCUMENT)
  @ApiConsumes("multipart/form-data")
  @ApiBody(UPLOAD)
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  @ApiTooManyRequestsResponse({ description: "Más de 20 subidas por minuto.", type: MessageDto })
  adminUpdate(@Req() request: ApiRequest, @Param("career") career: string, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => updateSupportDocument(web, document, this.deps.supportDocumentWrites(), career))
  }

  @Patch("admin/careers/:career/support-documents/:document/ai-reading")
  @ApiOperation({ summary: "Decide si el asistente del docente lee el documento (administración)." })
  @ApiParam(CAREER)
  @ApiParam(DOCUMENT)
  @ApiBody({ schema: { type: "object", required: ["ai_readable"], properties: { ai_readable: { type: "boolean" } } } })
  @ApiUnprocessableEntityResponse({ description: "Errores por campo.", type: ValidationErrorDto })
  adminAiReading(@Req() request: ApiRequest, @Param("career") career: string, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => setSupportDocumentAiReading(web, document, this.deps.supportDocumentWrites(), career))
  }

  @Delete("admin/careers/:career/support-documents/:document")
  @ApiOperation({ summary: "Elimina un documento de apoyo de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(DOCUMENT)
  adminRemove(@Req() request: ApiRequest, @Param("career") career: string, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => destroySupportDocument(web, document, this.deps.supportDocumentWrites(), career))
  }

  @Get("support-documents/:document/view")
  @ApiOperation({ summary: "Muestra la vista PDF del documento a la coordinación, a los docentes de la carrera o a administración." })
  @ApiParam({ name: "document", format: "uuid" })
  @ApiOkResponse({ description: "PDF en línea." })
  view(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => viewSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }

  @Get("support-documents/:document/download")
  @ApiOperation({ summary: "Descarga el archivo original del documento a la coordinación, a los docentes de la carrera o a administración." })
  @ApiParam({ name: "document", format: "uuid" })
  @ApiOkResponse({ description: "Archivo original como adjunto." })
  download(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => downloadSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }
}
