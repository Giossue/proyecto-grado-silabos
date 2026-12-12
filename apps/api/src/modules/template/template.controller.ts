import { Controller, Get, Inject, Post, Put } from "@nestjs/common"
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiProduces, ApiServiceUnavailableResponse, ApiTags, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { CurrentSession, Preloaded } from "../../common/decorators/current-session.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { AppSession } from "../../server/auth/types"
import type { TemplateTarget } from "../../server/configuration/templateReads"
import { TemplateFormBodyDto } from "./dto/template-form.dto"
import { TemplatePreloader } from "./template.preloader"
import { TemplateService } from "./template.service"
import { WebRequest } from "./web-request.decorator"

const ADMIN = "administrador"
const SESSION = { verified: true, activeRole: "required" } as const
const BOUND = { ...SESSION, preload: TemplatePreloader }
const VALIDATION = { description: "Errores por campo; también «Proceso activo» mientras hay un proceso de sílabos abierto.", type: ValidationErrorDto }
const MISSING = { description: "La plantilla o la pregunta no existe.", type: MessageDto }
const NO_EDITOR = { description: "«El editor de Word no está disponible»: falta configurar ONLYOFFICE.", type: MessageDto }
const NO_PREVIEW = { description: "«No se pudo preparar la vista previa».", type: MessageDto }
const DOCUMENT_FILE = { type: "string", format: "binary", description: "Documento de Word (.docx), máximo 10 MB." }
const DOCUMENT_UPLOAD = { schema: { type: "object", required: ["documento"], properties: { documento: DOCUMENT_FILE } } }
const DOCUMENT_SAVE = {
  schema: {
    type: "object",
    required: ["documento"],
    properties: { documento: DOCUMENT_FILE, hoja: { type: "string", format: "uuid", description: "Clave del documento que dio «Editar documento» (`configuracion.document.key`). Con ella, lo que se alineó en las tablas de la hoja se copia al formulario." } },
  },
}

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
  @ApiBody(DOCUMENT_SAVE)
  @ApiOkResponse({
    description:
      "Guarda el documento de Word y devuelve sus campos («campos»: clave, origen y alias). Cada campo debe existir en el formulario o en los datos del sistema. Con «hoja», copia al formulario la alineación cambiada en las celdas de sus tablas («formulario_cambiado»); «avisos» dice lo que no se pudo copiar.",
  })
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

  @Post(":template/document/editor")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: TemplateFormBodyDto, required: false })
  @ApiOkResponse({
    description:
      "Lo mismo que el GET, pero las tablas del formulario en la hoja toman la alineación del formulario enviado (el borrador). Un borrador incompleto no impide abrir: se usan las tablas que se puedan leer y, si no hay, las del formulario guardado.",
  })
  @ApiServiceUnavailableResponse(NO_EDITOR)
  @ApiNotFoundResponse(MISSING)
  draftDocumentEditor(@WebRequest() request: Request, @CurrentSession() session: AppSession, @Preloaded() target: TemplateTarget) {
    return this.templates.draftDocumentEditor(request, session, target)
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
