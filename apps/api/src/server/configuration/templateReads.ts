import path from "node:path"
import { fromController } from "../auth/controllerResponse"
import { requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession, SessionUser } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestRoot } from "../http/request"
import { apiJson, validationError } from "../http/responses"
import { canonicalJson } from "../documents/canonicalJson"
import { templateFor } from "./formTemplate"
import { list, phpShape, record, type PhpRecord } from "./phpValues"
import { encodeElements, notationNames } from "./templateNotation"
import { notationBlock } from "./templateShortForm"
import { templateInSpanish } from "./templateSpanish"
import { fieldConditions, normalizeBlock, TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { helpOf, IDENTIFICATION_SAMPLE, labelInDocument, resolveVariables, syllabusSectionPayload, teacherFieldKeys, type SyllabusTemplate } from "./templatePresentation"
import type { TemplateStore } from "../shared/templateStore"
import { binaryFileResponse } from "../files/binaryFileResponse"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"

export const FORBIDDEN = "No tiene permiso para hacer esto."

export type TemplateReadDeps = { bridge: BridgeDeps; store: TemplateStore }


export function managesTemplates(session: AppSession): boolean {
  return session.user.active && session.activeRole?.role === "administrador"
}

export async function findTemplate(templateId: string, store: TemplateStore): Promise<SyllabusTemplate | null> {
  const found = isUuid(templateId) ? await store.template() : null
  return found !== null && found.id === templateId.toLowerCase() ? found : null
}

export async function boundTemplate(
  request: Request,
  templateId: string,
  deps: TemplateReadDeps,
  beforeBinding: (user: SessionUser) => Promise<Response | null> | Response | null = () => null,
): Promise<{ session: AppSession; template: SyllabusTemplate } | Response> {
  let template: SyllabusTemplate | null = null
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async (user) => {
        const early = await beforeBinding(user)
        if (early) return early
        template = await findTemplate(templateId, deps.store)
        return template === null ? modelNotFound(MODELS.template, templateId) : null
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return session
  if (template === null) return modelNotFound(MODELS.template, templateId)
  return { session, template }
}

export async function teacherPreview(request: Request, templateId: string, deps: TemplateReadDeps): Promise<Response> {
  const bound = await boundTemplate(request, templateId, deps)
  if (bound instanceof Response) return bound
  if (!managesTemplates(bound.session)) return apiJson({ message: FORBIDDEN }, 403)
  return teacherPreviewOf(bound.template)
}

export function teacherPreviewOf(template: SyllabusTemplate): Response {
  const context = { identification: IDENTIFICATION_SAMPLE }
  const { definition, sections } = templateFor(template, resolveVariables(template.definition, context))
  try {
    return apiJson(
      phpShape({
        sections: sections.map((section) =>
          syllabusSectionPayload(section, (field) => field.initialText ?? field.content, context, definition),
        ),
      }),
    )
  } catch (error) {
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
}


function schemaUrl(request: Request): string {
  return `${requestRoot(request)}/plantilla.schema.json`
}

export async function templateSchema(request: Request): Promise<Response> {
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), "src", "server", "configuration", "plantilla.schema.json")
  return fromController(await binaryFileResponse(request, file, { "Content-Type": "application/schema+json", "Cache-Control": "public" }))
}

export async function exportTemplateJson(request: Request, templateId: string, deps: TemplateReadDeps): Promise<Response> {
  const bound = await boundTemplate(request, templateId, deps)
  if (bound instanceof Response) return bound
  if (!managesTemplates(bound.session)) return apiJson({ message: FORBIDDEN }, 403)
  return exportTemplateJsonOf(request, bound.template)
}

export function exportTemplateJsonOf(request: Request, template: SyllabusTemplate): Response {
  return apiJson(phpShape(templateExport(request, template, template.definition)))
}

function startsTheSame(kind: string, attrs: PhpRecord, definition: TemplateDefinition): boolean {
  try {
    const block = record(definition.blocks[kind])
    return canonicalJson(normalizeBlock(kind, block, attrs)) === canonicalJson(normalizeBlock(kind, block, { ...attrs, value: [] }))
  } catch (error) {
    if (error instanceof TemplateValidationError) return false
    throw error
  }
}

function withoutUntouchedTables(node: unknown, definition: TemplateDefinition): unknown {
  const found = record(node)
  if (found.type === "documentBlock") {
    const attrs = record(found.attrs)
    return startsTheSame(String(attrs.kind), attrs, definition) ? { ...found, attrs: { ...attrs, value: [] } } : node
  }
  return Array.isArray(found.content) ? { ...found, content: found.content.map((child) => withoutUntouchedTables(child, definition)) } : node
}

export function templateExport(request: Request, template: SyllabusTemplate, definition: TemplateDefinition): PhpRecord {
  const conditions = fieldConditions(definition)
  const contents = new Map(
    template.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields.map((field) => [field, record(withoutUntouchedTables(field.content, definition))] as const))),
  )
  const style = record(definition.document)
  const layouts = Object.values(definition.blocks).map((block) => ({ content: record(block).layout }))
  const names = notationNames([...contents.values(), ...layouts], Object.values(record(style.colors)))
  const blocks = Object.fromEntries(Object.entries(definition.blocks).map(([kind, block]) => [kind, notationBlock(record(block), names)]))
  return templateInSpanish({
    $schema: schemaUrl(request),
    ...(definition.response_policy === "protected" ? { response_policy: "protected" } : {}),
    ...(Object.keys(names.colors).length > 0 ? { colores: names.colors } : {}),
    ...(Object.keys(names.styles).length > 0 ? { estilos: names.styles } : {}),
    document: { ...style, colors: Object.fromEntries(Object.entries(record(style.colors)).map(([key, value]) => [key, names.color(value)])) },
    variables: definition.variables,
    blocks,
    required_sections: definition.required_sections,
    library_sections: definition.library_sections,
    teacher_fields: teacherFieldKeys(definition),
    presets: list(definition.presets).map((preset) => ({ key: given(preset, "key"), label: given(preset, "label"), field: given(preset, "field") })),
    sections: template.sections.map((section) => ({
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      fields: section.blocks.flatMap((block) =>
        block.fields.map((field) => ({
          key: field.key,
          label: field.label,
          quien_llena: field.responsible,
          content: encodeElements(list(contents.get(field)?.content ?? []), names),
          ...(field.key in conditions ? { show_if: conditions[field.key] } : {}),
          ...labelInDocument(definition, field.key),
          ...helpOf(definition, field.key),
        })),
      ),
    })),
  })
}

function given(value: unknown, key: string): unknown {
  const found = record(value)[key]
  return found === undefined ? null : found
}
