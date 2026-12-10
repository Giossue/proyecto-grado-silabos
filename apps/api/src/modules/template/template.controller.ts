import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put } from "@nestjs/common"
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiParam, ApiProduces, ApiServiceUnavailableResponse, ApiTags, ApiTooManyRequestsResponse, ApiUnprocessableEntityResponse } from "@nestjs/swagger"
import { Authenticated } from "../../common/decorators/authenticated.decorator"
import { CurrentSession, Preloaded } from "../../common/decorators/current-session.decorator"
import { Roles } from "../../common/decorators/roles.decorator"
import { MessageDto, ValidationErrorDto } from "../../common/dtos/api-responses.dto"
import type { AppSession } from "../../server/auth/types"
import { templateBlockCodeOf } from "../../server/configuration/templateBlockCode"
import type { StructureTarget } from "../../server/configuration/templateStructure"
import type { PhpArray } from "../../server/http/input"
import { AiReadPermissionDto } from "./dto/ai-read-permission.dto"
import { OfficialFormatDto } from "./dto/official-format.dto"
import { TemplateFormBodyDto } from "./dto/template-form.dto"
import { TemplateFieldPreloader, TemplatePreloader } from "./template.preloader"
import { TemplateService } from "./template.service"
import { PhpInput, WebRequest } from "./web-request.decorator"

const ADMIN = "administrador"
const SESSION = { verified: true, activeRole: "required" } as const
const BOUND = { ...SESSION, preload: TemplatePreloader }
const VALIDATION = { description: "Errores por campo; también «Proceso activo» mientras hay un proceso de sílabos abierto.", type: ValidationErrorDto }
const MISSING = { description: "La plantilla, la sección o el campo no existe.", type: MessageDto }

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
  @ApiCreatedResponse({ description: "Crea la plantilla vacía o con el formato oficial." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  create(@WebRequest() request: Request, @Body() _format: OfficialFormatDto, @PhpInput() input: PhpArray) {
    return this.templates.create(request, input)
  }

  @Get(":template")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Editor de la plantilla institucional." })
  @ApiNotFoundResponse(MISSING)
  show(@WebRequest() request: Request, @Preloaded() target: StructureTarget) {
    return this.templates.show(request, target)
  }

  @Get(":template/teacher-preview")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Secciones como las ve el docente, con datos de ejemplo." })
  @ApiNotFoundResponse(MISSING)
  teacherPreview(@Preloaded() target: StructureTarget) {
    return this.templates.teacherPreview(target)
  }

  @Get(":template/ai-permissions")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Por cada campo, si la IA del docente puede leerlo y, si está bloqueado, el motivo." })
  @ApiNotFoundResponse(MISSING)
  aiReadPermissions(@CurrentSession() session: AppSession, @Preloaded() target: StructureTarget) {
    return this.templates.aiReadPermissions(session, target)
  }

  @Put(":template/ai-permissions/:field")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiParam({ name: "field", format: "uuid" })
  @ApiBody({ type: AiReadPermissionDto })
  @ApiOkResponse({ description: "Activa o desactiva la lectura de la IA en un campo, también con un proceso de sílabos abierto." })
  @ApiUnprocessableEntityResponse({ description: "Valor no válido, o se intenta activar un campo bloqueado." })
  @ApiNotFoundResponse(MISSING)
  saveAiReadPermission(@CurrentSession() session: AppSession, @PhpInput() input: PhpArray, @Preloaded() target: StructureTarget, @Param("field") field: string) {
    return this.templates.saveAiReadPermission(session, input, target, field)
  }

  @Get(":template/json")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Exporta la plantilla en JSON canónico (plantilla.schema.json)." })
  @ApiNotFoundResponse(MISSING)
  exportJson(@WebRequest() request: Request, @Preloaded() target: StructureTarget) {
    return this.templates.exportJson(request, target)
  }

  @Put(":template/json")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ description: "Documento JSON de la plantilla (máximo 2 MB en UTF-8)." })
  @ApiOkResponse({ description: "Reemplaza la plantilla con el JSON importado.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  importJson(@WebRequest() request: Request, @PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.importJson(request, input, target)
  }

  @Get(":template/form")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Formulario que responde el docente, datos del sistema que el documento puede usar y si ya hay un documento de Word («tiene_documento»)." })
  @ApiNotFoundResponse(MISSING)
  templateForm(@Preloaded() target: StructureTarget) {
    return this.templates.templateForm(target)
  }

  @Put(":template/form")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ type: TemplateFormBodyDto })
  @ApiOkResponse({ description: "Guarda el formulario y lo devuelve como quedó guardado." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  saveTemplateForm(@WebRequest() request: Request, @Preloaded() target: StructureTarget) {
    return this.templates.saveTemplateForm(request, target)
  }

  @Get(":template/document")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiProduces("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
  @ApiOkResponse({ description: "Documento de Word (.docx) de la plantilla." })
  @ApiNotFoundResponse({ description: "La plantilla no existe, o «Todavía no hay documento.».", type: MessageDto })
  templateDocument(@Preloaded() target: StructureTarget) {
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
  saveTemplateDocument(@WebRequest() request: Request, @CurrentSession() session: AppSession, @Preloaded() target: StructureTarget) {
    return this.templates.saveTemplateDocument(request, session, target)
  }

  @Get(":template/document/editor")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Dirección del editor de Word (ONLYOFFICE) y su configuración firmada. Cada apertura parte del último documento guardado." })
  @ApiServiceUnavailableResponse(NO_EDITOR)
  @ApiNotFoundResponse(MISSING)
  templateDocumentEditor(@CurrentSession() session: AppSession, @Preloaded() target: StructureTarget) {
    return this.templates.templateDocumentEditor(session, target)
  }

  @Get(":template/document/pdf")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiProduces("application/pdf")
  @ApiOkResponse({ description: "PDF del documento de Word guardado, con los campos sin rellenar." })
  @ApiServiceUnavailableResponse(NO_PREVIEW)
  @ApiNotFoundResponse({ description: "La plantilla no existe, o «Todavía no hay documento.».", type: MessageDto })
  templateDocumentPdf(@Preloaded() target: StructureTarget) {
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

  @Post(":template/format")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Restablece la plantilla al formato oficial.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  format(@WebRequest() request: Request, @Preloaded() target: StructureTarget) {
    return this.templates.format(request, target)
  }

  @Post(":template/blocks/design")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Valida y arma la definición de una tabla repetible." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  designTable(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.designTable(input, target)
  }

  @Post(":template/draft/check")
  @Authenticated({ ...BOUND, rateLimit: { name: "throttle:120,1", maxAttempts: 120, decaySeconds: 60 } })
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Problemas del borrador del editor." })
  @ApiTooManyRequestsResponse({ description: "Más de 120 revisiones por minuto.", type: MessageDto })
  checkDraft(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.checkDraft(input, target)
  }

  @Post(":template/draft/impact")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Sílabos en curso afectados por el borrador." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  draftImpact(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.draftImpact(input, target)
  }

  @Post(":template/draft/block")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiBody({ description: "Borrador del editor («block_draft») y la sección («section») o la tabla («table»). Con «block_source» y «block_catalog» valida ese bloque escrito en forma corta. Los textos llegan sin recortar." })
  @ApiOkResponse({ description: "Sin «block_source»: el bloque en forma corta en español («code») y los catálogos de colores y estilos («catalog»). Con «block_source»: la sección o la tabla interna para el borrador; no guarda nada." })
  @ApiUnprocessableEntityResponse({ description: "Errores del bloque con su ruta en español.", type: ValidationErrorDto })
  draftBlock(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return templateBlockCodeOf(input, target.template)
  }

  @Post(":template/draft/preview")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Vista previa del borrador sin guardarlo." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  previewDraft(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.previewDraft(input, target)
  }

  @Delete(":template/structure")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Vacía la plantilla.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  clear(@WebRequest() request: Request, @Preloaded() target: StructureTarget) {
    return this.templates.clear(request, target)
  }

  @Post(":template/structure/sections")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiCreatedResponse({ description: "Agrega una sección." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  storeSection(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.storeSection(input, target)
  }

  @Patch(":template/structure/sections/order")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiOkResponse({ description: "Ordena las secciones.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  reorderSections(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.reorderSections(input, target)
  }

  @Delete(":template/structure/sections/order")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiNotFoundResponse(MISSING)
  destroyOrderSection(@Preloaded() target: StructureTarget) {
    return this.templates.destroySection(target, "order")
  }

  @Patch(":template/structure/sections/:section")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiParam({ name: "section", format: "uuid" })
  @ApiOkResponse({ description: "Cambia el título o la orientación de la sección.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  updateSection(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget, @Param("section") section: string) {
    return this.templates.updateSection(input, target, section)
  }

  @Delete(":template/structure/sections/:section")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiParam({ name: "section", format: "uuid" })
  @ApiOkResponse({ description: "Elimina la sección.", type: MessageDto })
  @ApiNotFoundResponse(MISSING)
  destroySection(@Preloaded() target: StructureTarget, @Param("section") section: string) {
    return this.templates.destroySection(target, section)
  }

  @Post(":template/structure/sections/:section/fields")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiParam({ name: "section", format: "uuid" })
  @ApiCreatedResponse({ description: "Agrega un campo a la sección." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  storeField(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget, @Param("section") section: string) {
    return this.templates.storeField(input, target, section)
  }

  @Patch(":template/structure/sections/:section/fields/order")
  @Authenticated(BOUND)
  @Roles(ADMIN)
  @ApiParam({ name: "section", format: "uuid" })
  @ApiOkResponse({ description: "Ordena los campos de la sección.", type: MessageDto })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  reorderFields(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget, @Param("section") section: string) {
    return this.templates.reorderFields(input, target, section)
  }

  @Patch(":template/structure/fields/:field")
  @Authenticated({ ...SESSION, preload: TemplateFieldPreloader })
  @Roles(ADMIN)
  @ApiParam({ name: "field", format: "uuid" })
  @ApiOkResponse({ description: "Cambia el campo." })
  @ApiUnprocessableEntityResponse(VALIDATION)
  @ApiNotFoundResponse(MISSING)
  updateField(@PhpInput() input: PhpArray, @Preloaded() target: StructureTarget) {
    return this.templates.updateField(input, target)
  }

  @Delete(":template/structure/fields/:field")
  @Authenticated({ ...SESSION, preload: TemplateFieldPreloader })
  @Roles(ADMIN)
  @ApiParam({ name: "field", format: "uuid" })
  @ApiOkResponse({ description: "Elimina el campo.", type: MessageDto })
  @ApiNotFoundResponse(MISSING)
  destroyField(@Preloaded() target: StructureTarget) {
    return this.templates.destroyField(target)
  }
}
