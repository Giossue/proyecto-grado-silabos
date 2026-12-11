import { Controller, Get, Inject, Param, Post, Put } from "@nestjs/common"
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiProduces, ApiServiceUnavailableResponse, ApiTags, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { CurrentSession, Preloaded } from "../../common/decorators/current-session.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { AppSession } from "../../server/auth/types"
import type { TemplateTarget } from "../../server/configuration/templateReads"
import type { PhpArray } from "../../server/http/input"
import { AiReadPermissionDto } from "./dto/ai-read-permission.dto"
import { TemplateFormBodyDto } from "./dto/template-form.dto"
import { TemplatePreloader } from "./template.preloader"
import { TemplateService } from "./template.service"
import { PhpInput, WebRequest } from "./web-request.decorator"

const ADMIN = "administrador"
const SESSION = { verified: true, activeRole: "required" } as const
const BOUND = { ...SESSION, preload: TemplatePreloader }
const VALIDATION = { description: "Errores por campo; también «Proceso activo» mientras hay un proceso de sílabos abierto.", type: ValidationErrorDto }
const MISSING = { description: "La plantilla o la pregunta no existe.", type: MessageDto }
const NO_EDITOR = { description: "«El editor de Word no está disponible»: falta configurar ONLYOFFICE.", type: MessageDto }
const NO_PREVIEW = { description: "«No se pudo preparar la vista previa».", type: MessageDto }
const DOCUMENT_UPLOAD = { schema: { type: "object", required: ["documento"], properties: { documento: { type: "string", format: "binary", description: "Documento de Word (.docx), máximo 10 MB." } } } }

@ApiTags("Plantilla")
@Controller("admin/template")
export class TemplateController {
  constructor(@Inject(TemplateService) private readonly templates: TemplateService) {}

  @Get()
  @Authenticated(SESSION)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Editor de la plantilla institucional, o `template: null` si todavía no existe." })
  index(@WebRequest() request: Request) {
    return this.templates.index(request)
  }

  @Post()
  @Authenticated(SESSION)
  @Roles(ADMIN)
  @ApiCreatedResponse({ description: "Crea la plantilla vacía." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  create() {
    return this.templates.create()
  }

  @Get(":template")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Editor de la plantilla institucional." })
  @ApiNotFoundResponse(MISSING)
  show(@WebRequest() request: Request, @Preloaded() target: TemplateTarget) {
    return this.templates.show(request, target)
  }

  @Get(":template/ai-permissions")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Por cada campo, si la IA del docente puede leerlo y, si está bloqueado, el motivo." })
  @ApiNotFoundResponse(MISSING)
  aiReadPermissions(@CurrentSession() session: AppSession, @Preloaded() target: TemplateTarget) {
    return this.templates.aiReadPermissions(session, target)
  }

  @Put(":template/ai-permissions/:field")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: AiReadPermissionDto })
  @ApiOkResponse({ description: "Activa o desactiva la lectura de la IA en un campo, también con un proceso de sílabos abierto." })
  @ApiUnprocessableEntityResponse({ description: "Valor no válido, o se intenta activar un campo bloqueado." })
  @ApiNotFoundResponse(MISSING)
  saveAiReadPermission(@CurrentSession() session: AppSession, @PhpInput() input: PhpArray, @Preloaded() target: TemplateTarget, @Param("field") field: string) {
    return this.templates.saveAiReadPermission(session, input, target, field)
  }

  @Get(":template/form")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Formulario que responde el docente, datos del sistema que el documento puede usar y si ya hay un documento de Word («tiene_documento»)." })
  @ApiNotFoundResponse(MISSING)
  templateForm(@Preloaded() target: TemplateTarget) {
    return this.templates.templateForm(target)
  }

  @Put(":template/form")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: TemplateFormBodyDto })
  @ApiOkResponse({ description: "Guarda el formulario y lo devuelve como quedó guardado." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  saveTemplateForm(@WebRequest() request: Request, @Preloaded() target: TemplateTarget) {
    return this.templates.saveTemplateForm(request, target)
  }

  @Post(":template/form/impact")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: TemplateFormBodyDto })
  @ApiOkResponse({ description: "Sílabos en curso que cambian si se guarda el formulario enviado." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  templateFormImpact(@WebRequest() request: Request) {
    return this.templates.templateFormImpact(request)
  }

  @Post(":template/form/preview")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: TemplateFormBodyDto })
  @ApiOkResponse({ description: "Secciones del formulario enviado como las ve el docente, con datos de ejemplo y sin guardarlo." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  previewTemplateForm(@WebRequest() request: Request, @Preloaded() target: TemplateTarget) {
    return this.templates.previewTemplateForm(request, target)
  }

  @Get(":template/document")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiProduces("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
  @ApiOkResponse({ description: "Documento de Word (.docx) de la plantilla." })
  @ApiNotFoundResponse({ description: "La plantilla no existe, o «Todavía no hay documento.».", type: MessageDto })
  templateDocument(@Preloaded() target: TemplateTarget) {
    return this.templates.templateDocument(target)
  }

  @Put(":template/document")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiConsumes("multipart/form-data")
  @ApiBody(DOCUMENT_UPLOAD)
  @ApiOkResponse({ description: "Guarda el documento de Word y devuelve sus campos («campos»: clave, origen y alias). Cada campo debe existir en el formulario o en los datos del sistema." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  saveTemplateDocument(@WebRequest() request: Request, @CurrentSession() session: AppSession, @Preloaded() target: TemplateTarget) {
    return this.templates.saveTemplateDocument(request, session, target)
  }

  @Get(":template/document/editor")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Dirección del editor de Word (ONLYOFFICE) y su configuración firmada. Cada apertura parte del último documento guardado." })
  @ApiServiceUnavailableResponse(NO_EDITOR)
  @ApiNotFoundResponse(MISSING)
  templateDocumentEditor(@CurrentSession() session: AppSession, @Preloaded() target: TemplateTarget) {
    return this.templates.templateDocumentEditor(session, target)
  }

  @Get(":template/document/pdf")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiProduces("application/pdf")
  @ApiOkResponse({ description: "PDF del documento de Word guardado, con los campos sin rellenar." })
  @ApiServiceUnavailableResponse(NO_PREVIEW)
  @ApiNotFoundResponse({ description: "La plantilla no existe, o «Todavía no hay documento.».", type: MessageDto })
  templateDocumentPdf(@Preloaded() target: TemplateTarget) {
    return this.templates.templateDocumentPdf(target)
  }

  @Post(":template/document/pdf")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiConsumes("multipart/form-data")
  @ApiBody(DOCUMENT_UPLOAD)
  @ApiProduces("application/pdf")
  @ApiOkResponse({ description: "PDF de un documento de Word todavía sin guardar. No guarda nada ni exige que sus campos existan." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiServiceUnavailableResponse(NO_PREVIEW)
  @ApiNotFoundResponse(MISSING)
  uploadedDocumentPdf(@WebRequest() request: Request) {
    return this.templates.uploadedDocumentPdf(request)
  }

  @Post(":template/logo")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiConsumes("multipart/form-data")
  @ApiOkResponse({ description: "Guarda el logo institucional (PNG) y devuelve su URL." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  uploadLogo(@WebRequest() request: Request) {
    return this.templates.uploadLogo(request)
  }
}
