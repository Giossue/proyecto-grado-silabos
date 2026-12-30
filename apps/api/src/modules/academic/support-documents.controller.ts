import { Controller, Delete, Get, HttpCode, Inject, Param, Post, Put, Req } from "@nestjs/common"
import { ApiBody, ApiConflictResponse, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiTooManyRequestsResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { SUPPORT_TYPE_HINT_MAX, SUPPORT_TYPE_NAME_MAX } from "@silabos/shared/schemas/academic"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { ApiRequest } from "../../common/http/web-request"
import type { WebReply } from "../../common/http/web-reply"
import { coordinationSupportDocuments, supportDocumentTypes } from "../../server/academic/supportDocuments"
import { destroySupportDocumentType, storeSupportDocumentType, updateSupportDocumentType } from "../../server/academic/supportDocumentTypes"
import { destroyCareerDocument, destroyInstitutionalDocument, downloadSupportDocument, processSupportDocument, uploadCareerDocument, uploadInstitutionalDocument, viewSupportDocument } from "../../server/academic/supportDocumentWrites"
import { handled, SessionInHandler } from "./academic-handler"
import { AcademicDeps } from "./academic-deps"

const CAREER = { name: "career", format: "uuid", description: "Carrera sobre la que trabaja el administrador." }
const DOCUMENT = { name: "document", format: "uuid" }
const TYPE = { name: "type", format: "uuid", description: "Tipo de documento que pide Administración." }
const FILE = { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary", description: "PDF de hasta 5 MB. Reemplaza al que hubiera." } } } }
const TYPE_BODY = {
  schema: {
    type: "object",
    required: ["name", "hint", "institutional"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: SUPPORT_TYPE_NAME_MAX },
      hint: { type: "string", minLength: 1, maxLength: SUPPORT_TYPE_HINT_MAX, description: "Qué archivo se debe subir." },
      institutional: { type: "boolean", description: "Un solo archivo para todas las carreras, que sube Administración." },
    },
  },
}
const INVALID = { description: "Errores por campo.", type: ValidationErrorDto }
const SHOWN = { name: "career", format: "uuid", description: "Carrera que muestra la pantalla (`career` de la lista)." }
const OTHER_CAREER = { description: "El rol activo ya es de otra carrera: no se cambia nada.", type: MessageDto }
const LIMITED = { description: "Más de 20 subidas por minuto.", type: MessageDto }

@ApiTags("Documentos de apoyo")
@SessionInHandler()
@Controller()
export class SupportDocumentsController {
  constructor(@Inject(AcademicDeps) private readonly deps: AcademicDeps) {}

  @Get("coordination/support-documents")
  @ApiOperation({ summary: "Documentos que pide Administración, con el archivo de la carrera y el paso en que va (stage)." })
  list(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => coordinationSupportDocuments(web, this.deps.supportDocuments()))
  }

  @Post("coordination/support-documents/:type")
  @ApiOperation({ summary: "Sube o reemplaza el PDF de la carrera (20 por minuto) y encola su lectura." })
  @ApiParam(TYPE)
  @ApiQuery(SHOWN)
  @ApiConflictResponse(OTHER_CAREER)
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE)
  @ApiUnprocessableEntityResponse(INVALID)
  @ApiTooManyRequestsResponse(LIMITED)
  upload(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => uploadCareerDocument(web, type, this.deps.supportDocumentWrites()))
  }

  @Delete("coordination/support-documents/:type")
  @ApiOperation({ summary: "Elimina el PDF de la carrera." })
  @ApiParam(TYPE)
  @ApiQuery(SHOWN)
  @ApiConflictResponse(OTHER_CAREER)
  remove(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => destroyCareerDocument(web, type, this.deps.supportDocumentWrites()))
  }

  @Get("admin/careers/:career/support-documents")
  @ApiOperation({ summary: "Documentos de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  adminList(@Req() request: ApiRequest, @Param("career") career: string): Promise<WebReply> {
    return handled(request, (web) => coordinationSupportDocuments(web, this.deps.supportDocuments(), career))
  }

  @Post("admin/careers/:career/support-documents/:type")
  @ApiOperation({ summary: "Sube o reemplaza el PDF de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(TYPE)
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE)
  @ApiUnprocessableEntityResponse(INVALID)
  @ApiTooManyRequestsResponse(LIMITED)
  adminUpload(@Req() request: ApiRequest, @Param("career") career: string, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => uploadCareerDocument(web, type, this.deps.supportDocumentWrites(), career))
  }

  @Delete("admin/careers/:career/support-documents/:type")
  @ApiOperation({ summary: "Elimina el PDF de la carrera indicada (administración)." })
  @ApiParam(CAREER)
  @ApiParam(TYPE)
  adminRemove(@Req() request: ApiRequest, @Param("career") career: string, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => destroyCareerDocument(web, type, this.deps.supportDocumentWrites(), career))
  }

  @Get("admin/support-document-types")
  @ApiOperation({ summary: "Tipos de documento que se piden, con el archivo de los institucionales y cuántas carreras subieron los demás." })
  types(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => supportDocumentTypes(web, this.deps.supportDocuments()))
  }

  @Post("admin/support-document-types")
  @ApiOperation({ summary: "Agrega un tipo de documento." })
  @ApiBody(TYPE_BODY)
  @ApiUnprocessableEntityResponse(INVALID)
  storeType(@Req() request: ApiRequest): Promise<WebReply> {
    return handled(request, (web) => storeSupportDocumentType(web, this.deps.supportDocumentTypes()))
  }

  @Put("admin/support-document-types/:type")
  @ApiOperation({ summary: "Cambia un tipo de documento. Con archivos subidos no cambia quién lo sube." })
  @ApiParam(TYPE)
  @ApiBody(TYPE_BODY)
  @ApiUnprocessableEntityResponse(INVALID)
  updateType(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => updateSupportDocumentType(web, type, this.deps.supportDocumentTypes()))
  }

  @Delete("admin/support-document-types/:type")
  @ApiOperation({ summary: "Elimina un tipo de documento con todos sus archivos." })
  @ApiParam(TYPE)
  removeType(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => destroySupportDocumentType(web, type, this.deps.supportDocumentTypes()))
  }

  @Post("admin/support-document-types/:type/document")
  @ApiOperation({ summary: "Sube o reemplaza el PDF de un tipo institucional, el mismo para todas las carreras." })
  @ApiParam(TYPE)
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE)
  @ApiUnprocessableEntityResponse(INVALID)
  @ApiTooManyRequestsResponse(LIMITED)
  uploadInstitutional(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => uploadInstitutionalDocument(web, type, this.deps.supportDocumentWrites()))
  }

  @Delete("admin/support-document-types/:type/document")
  @ApiOperation({ summary: "Elimina el PDF de un tipo institucional." })
  @ApiParam(TYPE)
  removeInstitutional(@Req() request: ApiRequest, @Param("type") type: string): Promise<WebReply> {
    return handled(request, (web) => destroyInstitutionalDocument(web, type, this.deps.supportDocumentWrites()))
  }

  @Post("support-documents/:document/process")
  @HttpCode(200)
  @ApiOperation({ summary: "Vuelve a poner en cola un documento que la IA no pudo procesar. Lo pide quien lo sube." })
  @ApiParam(DOCUMENT)
  process(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => processSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }

  @Get("support-documents/:document/view")
  @ApiOperation({ summary: "PDF para verlo en pantalla." })
  @ApiParam(DOCUMENT)
  view(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => viewSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }

  @Get("support-documents/:document/download")
  @ApiOperation({ summary: "PDF como adjunto, con el nombre con que se subió." })
  @ApiParam(DOCUMENT)
  download(@Req() request: ApiRequest, @Param("document") document: string): Promise<WebReply> {
    return handled(request, (web) => downloadSupportDocument(web, document, this.deps.supportDocumentWrites()))
  }
}
