import { requireSession } from "../auth/requireSession"
import { apiJson } from "../http/responses"
import { defaultFacultyUrl, institutionUrl } from "./institutionalLogos"
import { list, phpIntCast, phpShape, record, type PhpRecord } from "./phpValues"
import { blockDesigns } from "./repeatableTable"
import { afterApprovalVariables, documentAppearance, isTeacherField, numericVariables, presentDefinition, variableCatalog, type SyllabusTemplate } from "./templatePresentation"
import { boundTemplate, FORBIDDEN, managesTemplates, type TemplateReadDeps } from "./templateReads"
import { INSTITUTIONAL, type TemplateDefinition } from "./templateRuntime"

export type TemplateLock = { period: string | null; deliveryOn: string | null }

export interface TemplateLockStore {
  processLock(): Promise<TemplateLock | null>
  changedDuringPause(templateId: string): Promise<boolean>
}

export type TemplateBuilderDeps = TemplateReadDeps & { locks: TemplateLockStore }

const PROCESS_LOCK = "Proceso activo"
const INSTITUTIONAL_NAME = "Plantilla institucional de sílabo"
const INSTITUTION_SIZE = { width: 1012, height: 190 }
const FACULTY_SIZE = { width: 600, height: 180 }

function lockDetail(lock: TemplateLock | null): PhpRecord | null {
  return lock === null ? null : { scope: "process", period: lock.period, delivery_on: lock.deliveryOn }
}

function numberFormat(value: number): string {
  return value.toFixed(1).replace(".", ",")
}

function layoutOptions(document: PhpRecord): PhpRecord {
  const choices = record(document.choices)
  const points = (values: unknown) => list(values).map((value) => ({ value: phpIntCast(value), label: `${phpIntCast(value)} pt` }))
  return {
    body_sizes: points(choices.body),
    title_sizes: points(choices.title),
    section_sizes: points(choices.section),
    margins: list(choices.margin_cm).map((value) => ({ value: Number(value), label: `${numberFormat(Number(value))} cm` })),
  }
}

function documentLayout(document: PhpRecord): PhpRecord {
  const sizes = record(document.sizes)
  return { margin_cm: Number(document.margin_cm), title_font_size: phpIntCast(sizes.title), section_font_size: phpIntCast(sizes.section), body_font_size: phpIntCast(sizes.body) }
}

function presets(definition: TemplateDefinition): PhpRecord[] {
  return list(definition.presets).map((raw) => {
    const preset = record(raw)
    const teacher = preset.quien_llena !== INSTITUTIONAL && isTeacherField({ key: String(preset.field) }, definition)
    return { key: preset.key, field_key: preset.field, label: preset.label, quien_llena: preset.quien_llena, ...(teacher ? { teacher_only: true } : {}), content: preset.content }
  })
}

async function builderProps(request: Request, template: SyllabusTemplate, definition: TemplateDefinition, deps: Pick<TemplateBuilderDeps, "locks">): Promise<PhpRecord> {
  const lock = await deps.locks.processLock()
  const document = definition.document
  return {
    processLock: lock === null ? null : PROCESS_LOCK,
    processLockDetail: lockDetail(lock),
    templateChangedDuringPause: await deps.locks.changedDuringPause(template.id),
    variables: variableCatalog(definition),
    goals: numericVariables(definition),
    afterApproval: afterApprovalVariables(definition),
    presets: presets(definition),
    definition: presentDefinition(definition),
    blockDesigns: blockDesigns(definition),
    logos: { institution: await institutionUrl(request), faculty: await defaultFacultyUrl(request), institution_size: INSTITUTION_SIZE, faculty_size: FACULTY_SIZE },
    template: {
      id: template.id,
      name: INSTITUTIONAL_NAME,
      appearance: documentAppearance(document),
      layout: documentLayout(document),
      layoutOptions: layoutOptions(document),
      titleBlock: { text: record(document.title).text ?? null },
    },
  }
}

export async function templateIndex(request: Request, deps: TemplateBuilderDeps): Promise<Response> {
  let template: SyllabusTemplate | null = null
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async () => {
        template = await deps.store.template()
        return null
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return session
  if (!managesTemplates(session)) return apiJson({ message: FORBIDDEN }, 403)
  return templateIndexOf(request, template as SyllabusTemplate | null, deps)
}

export async function templateIndexOf(request: Request, found: SyllabusTemplate | null, deps: Pick<TemplateBuilderDeps, "locks">): Promise<Response> {
  if (found === null) {
    const lock = await deps.locks.processLock()
    return apiJson({ processLock: lock === null ? null : PROCESS_LOCK, processLockDetail: lockDetail(lock), template: null })
  }
  return builderResponse(request, found, deps)
}

async function builderResponse(request: Request, template: SyllabusTemplate, deps: Pick<TemplateBuilderDeps, "locks">): Promise<Response> {
  const props = phpShape(await builderProps(request, template, template.definition, deps)) as PhpRecord
  return apiJson({ ...props, template: { ...record(props.template), formulario: template.form ?? { secciones: [] } } })
}

export async function templateShow(request: Request, templateId: string, deps: TemplateBuilderDeps): Promise<Response> {
  const bound = await boundTemplate(request, templateId, deps)
  if (bound instanceof Response) return bound
  if (!managesTemplates(bound.session)) return apiJson({ message: FORBIDDEN }, 403)
  return templateShowOf(request, bound.template, deps)
}

export async function templateShowOf(request: Request, template: SyllabusTemplate, deps: Pick<TemplateBuilderDeps, "locks">): Promise<Response> {
  return builderResponse(request, template, deps)
}
