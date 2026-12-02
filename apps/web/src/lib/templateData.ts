import type { TemplatePreset, TemplatePresetDraft, TemplateSectionPayload, TemplateVariableDraft } from "@/api/template"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"

export type VariableDraft = TemplateVariableDraft
export type VariableDrafts = Record<string, VariableDraft>
export type PresetDraft = TemplatePresetDraft
export type DataUsers = { sections: TemplateSectionPayload[]; blocks: Record<string, BlockDefinition>; presets: TemplatePreset[] }

const KEY = /^[a-z][a-z0-9_]{0,99}$/
const VARIABLE_KEYS = ["etiqueta", "fuente", "ejemplo", "formato", "igual_a"] as const
const SOURCE_GROUPS: Record<string, string> = { identificacion: "Identificación", aprobacion: "Aprobación", firma: "Firma" }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

export const isDataKey = (value: string): boolean => KEY.test(value)

export function variablesFromExport(exported: unknown): VariableDrafts {
  const found = isRecord(exported) && isRecord(exported.variables) ? exported.variables : {}
  return Object.fromEntries(
    Object.entries(found).flatMap(([key, raw]) => {
      if (!isRecord(raw)) return []
      const variable = Object.fromEntries(VARIABLE_KEYS.filter((name) => typeof raw[name] === "string").map((name) => [name, raw[name]])) as VariableDraft
      return [[key, variable]]
    }),
  )
}

export function sourceLabel(source: string): string {
  const [group, ...rest] = source.split(".")
  const name = rest.join(".").replaceAll("_", " ")
  return `${SOURCE_GROUPS[group ?? ""] ?? group}: ${name}`
}

export function dataKey(label: string, taken: string[]): string {
  const base =
    label
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^[^a-z]+|_+$/g, "")
      .slice(0, 60) || "dato"
  if (!taken.includes(base)) return base
  let index = 2
  while (taken.includes(`${base}_${index}`)) index += 1
  return `${base}_${index}`
}

export function variableCatalog(drafts: VariableDrafts, saved: TemplateVariable[] = []): TemplateVariable[] {
  const known = new Map(saved.map((variable) => [variable.key, variable]))
  return Object.entries(drafts).map(([key, variable]) => {
    const before = known.get(key)
    const sample = variable.igual_a !== undefined ? (variable.ejemplo ?? "") : variable.fuente.startsWith("firma.") ? "" : variable.ejemplo || variable.etiqueta
    return { ...(before ?? {}), key, label: variable.etiqueta, sample: before && before.sample !== undefined && sameSample(before, variable) ? before.sample : sample }
  })
}

function sameSample(before: TemplateVariable, variable: VariableDraft): boolean {
  return before.sample === (variable.ejemplo ?? before.sample)
}

export function presetsFromCatalog(presets: TemplatePreset[] = []): PresetDraft[] {
  return presets.map((preset) => ({ key: preset.key, label: preset.label, field: preset.field_key }))
}

export function presetCatalog(drafts: PresetDraft[], saved: TemplatePreset[], sections: TemplateSectionPayload[]): TemplatePreset[] {
  const fields = new Map(sections.flatMap((section) => section.fields).map((field) => [field.key, field]))
  return drafts.flatMap((draft) => {
    const field = fields.get(draft.field)
    const before = saved.find((preset) => preset.key === draft.key && preset.field_key === draft.field)
    if (!field) return before ? [{ ...before, label: draft.label }] : []
    return [{ key: draft.key, field_key: draft.field, label: draft.label, quien_llena: field.quien_llena, ...(field.teacher_only ? { teacher_only: true } : {}), content: JSON.parse(JSON.stringify(field.content)) as DocumentNode }]
  })
}

function mentions(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((item) => mentions(item, key))
  if (!isRecord(value)) return false
  if (value.type === "variable" && isRecord(value.attrs) && value.attrs.id === key) return true
  if (value.variable === key) return true
  return Object.values(value).some((item) => mentions(item, key))
}

export function variableUses(key: string, users: DataUsers): string[] {
  const places = [
    ...users.sections.flatMap((section) => section.fields).filter((field) => mentions(field.content, key)).map((field) => `el campo «${field.label.trim() || field.key}»`),
    ...Object.entries(users.blocks).filter(([, block]) => mentions(block, key)).map(([kind, block]) => `la tabla «${block.label || kind}»`),
    ...users.presets.filter((preset) => mentions(preset.content, key)).map((preset) => `el contenido predefinido «${preset.label}»`),
  ]
  return [...new Set(places)]
}

export function usedMessage(places: string[]): string {
  const list = places.length === 1 ? places[0] : `${places.slice(0, -1).join(", ")} y ${places.at(-1)}`
  return `No se puede borrar: se usa en ${list}. Quítelo de ahí primero`
}

export const sameData = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right)
