import { z } from "zod"
import { collapsedSetting, responseHasOptions, responseSettingNames, scaleSettingProblem, type ResponseDisplay, type ResponseSettingName, type ResponseSettings } from "../lib/responseKinds"
import {
  addFailures,
  checkItems,
  childItems,
  field,
  fieldFailures,
  is,
  itemsAt,
  nestedItems,
  nullableField,
  prohibitedField,
  requiredField,
  sometimesField,
  valueAt,
  type Check,
} from "./fields"

export const KEY_PATTERN = /^[a-z][a-z0-9_]*$/
export const RESPONSIBLES = ["carrera", "institucional"]
export const ORIENTATIONS = ["portrait", "landscape"]
export const KEY_MAX = 100
export const TITLE_MAX = 180

type Failures = (value: unknown, attribute: string) => string[] | Promise<string[]>

export const officialFormatSchema = z.object({ official: sometimesField("formato oficial", [is.boolean()]) })

export const aiReadPermissionSchema = z.object({ readable: requiredField("lectura de la IA", [is.boolean()]) })

export const aiReadPermissionBody = z.object({ readable: z.boolean().describe("La IA del docente puede leer el campo.") })

const SECTION_KEY_TAKEN = "La clave ya está siendo utilizada por otra sección."

export function sectionSchema(takenKeys: readonly string[] | null) {
  return z.object({
    title: requiredField("título", [is.string(), is.max(TITLE_MAX)]),
    orientation: sometimesField("orientación", [is.oneOf(ORIENTATIONS)]),
    position: sometimesField("posición", [is.integer(), is.min(1)]),
    ...(takenKeys === null
      ? {}
      : {
          key: requiredField("código de referencia", [
            is.string(),
            is.matches(KEY_PATTERN),
            is.max(KEY_MAX),
            is.refined((value) => (takenKeys.includes(value as string) ? [SECTION_KEY_TAKEN] : [])),
          ]),
        }),
  })
}

export function sectionOrderSchema(sectionIds: readonly string[]) {
  return z
    .object({ section_ids: requiredField("secciones", [is.array(), is.min(1)]) })
    .superRefine(async (input, context) => {
      await checkItems(context, itemsAt(input.section_ids, ["section_ids"]), "sección", [
        is.uuid(),
        is.distinct(),
        is.refined((value) => (typeof value !== "string" || !sectionIds.includes(value) ? ["La sección seleccionada no pertenece a la plantilla."] : [])),
      ], { required: true })
    })
}

export const fieldOrderSchema = z
  .object({ field_ids: requiredField("campos", [is.array(), is.min(1)]) })
  .superRefine(async (input, context) => {
    await checkItems(context, itemsAt(input.field_ids, ["field_ids"]), "campo", [is.uuid(), is.distinct()], { required: true })
  })

export function templateFieldSchema({ creating, keyAvailable }: { creating: boolean; keyAvailable?: (value: unknown) => Promise<boolean> }) {
  return z.object({
    label: nullableField("título", [is.string(), is.max(TITLE_MAX)]),
    quien_llena: field("quién lo llena", [is.oneOf(RESPONSIBLES)], creating ? { required: true } : { sometimes: true }),
    content: field("contenido", [is.array()], creating ? { required: true } : { sometimes: true }),
    type: prohibitedField("tipo retirado"),
    config: prohibitedField("configuración retirada"),
    ...(creating
      ? {
          position: sometimesField("posición", [is.integer(), is.min(1)]),
          key: requiredField("clave", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), ...(keyAvailable ? [is.unique(keyAvailable)] : [])]),
        }
      : {}),
  })
}

export const FIELD_HELP_MAX = 200
export const FIELD_LIMIT_MIN = 1
export const FIELD_LIMIT_MAX = 50000
export const FIELD_LIMIT_INVALID = "El límite de caracteres debe ser un número entero entre 1 y 50 000."

export const DRAFT_ROOT_KEYS = ["document", "variables", "blocks", "required_sections", "library_sections", "presets", "response_policy"]

const ROOT_LABELS: Record<string, string> = {
  document: "documento",
  variables: "datos del sistema",
  blocks: "bloques",
  response_policy: "política de respuestas",
  required_sections: "secciones obligatorias",
  library_sections: "secciones de biblioteca",
  presets: "plantillas listas",
}

type DraftOptions = {
  formatVersion: number
  choices: (key: string) => string[]
  repeatedFieldKey: (value: unknown) => string[]
  contentFailures: Failures
}

export function templateDraftSchema(options: DraftOptions) {
  const roots = Object.fromEntries(
    DRAFT_ROOT_KEYS.map((key) => [key, key === "response_policy" ? sometimesField(ROOT_LABELS[key], [is.oneOf(["protected"])]) : sometimesField(ROOT_LABELS[key], [is.array()])]),
  )
  const layout: [string, string, Check, string][] = [
    ["margin_cm", "margen", is.numeric(), "margin_cm"],
    ["title_font_size", "tamaño del título", is.integer(), "title"],
    ["section_font_size", "tamaño de las secciones", is.integer(), "section"],
    ["body_font_size", "tamaño del contenido", is.integer(), "body"],
  ]
  return z
    .object({
      version: requiredField("versión", [is.integer(), is.oneOf(["1", String(options.formatVersion)])]),
      title: sometimesField("título del documento", [is.string(), is.max(TITLE_MAX)], { nullable: true }),
      layout: sometimesField("diseño", [is.array()]),
      lists: sometimesField("listas", [is.array(), is.max(20)]),
      block_changes: sometimesField("tablas cambiadas", [is.array(), is.max(20)]),
      ...roots,
      sections: field("secciones", [is.array(), is.max(60)], { present: true }),
    })
    .meta({ errorOrder: ["version", "title", "layout", ...layout.map(([key]) => `layout.${key}`), "lists", "block_changes", ...DRAFT_ROOT_KEYS, "sections"] })
    .superRefine(async (input, context) => {
      for (const [key, label, type, choice] of layout) {
        addFailures(context, ["layout", key], await fieldFailures(valueAt(input.layout, key), label, [type, is.oneOf(options.choices(choice))], { sometimes: true }))
      }
      const lists = itemsAt(input.lists, ["lists"])
      await checkItems(context, nestedItems(lists, "block"), "bloque de la lista", [is.string(), is.max(40)], { required: true })
      await checkItems(context, nestedItems(lists, "path"), "lista", [is.string(), is.max(200)], { required: true })
      await checkItems(context, nestedItems(lists, "min"), "mínimo", [is.integer(), is.min(0), is.max(100)], { required: true })
      await checkItems(context, nestedItems(lists, "max"), "máximo", [is.integer(), is.min(1), is.max(100)], { required: true })
      await checkItems(context, nestedItems(lists, "initial"), "al empezar", [is.integer(), is.min(0), is.max(100)], { required: true })
      const sections = itemsAt(input.sections, ["sections"])
      await checkItems(context, nestedItems(sections, "key"), "clave de la sección", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), is.distinct()], { required: true })
      await checkItems(context, nestedItems(sections, "title"), "título de la sección", [is.string(), is.max(TITLE_MAX)], { required: true })
      await checkItems(context, nestedItems(sections, "orientation"), "orientación", [is.oneOf(ORIENTATIONS)], { sometimes: true })
      await checkItems(context, nestedItems(sections, "fields"), "campos", [is.array(), is.max(60)], { sometimes: true })
      const fields = childItems(sections, "fields")
      await checkItems(context, nestedItems(fields, "key"), "clave del campo", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), is.refined(options.repeatedFieldKey)], { required: true })
      await checkItems(context, nestedItems(fields, "label"), "nombre del campo", [is.string(), is.max(TITLE_MAX)], { nullable: true })
      await checkItems(context, nestedItems(fields, "quien_llena"), "quién lo llena", [is.oneOf(RESPONSIBLES)], { required: true })
      await checkItems(context, nestedItems(fields, "show_if"), "mostrar solo si", [is.array()], { sometimes: true, nullable: true })
      await checkItems(context, nestedItems(fields, "help"), "ayuda", [is.string(), is.max(FIELD_HELP_MAX)], { sometimes: true, nullable: true })
      await checkItems(context, nestedItems(fields, "content"), "contenido", [is.refined(options.contentFailures)], { required: true })
    })
}

export const CONDITION_OPTIONS_REQUIRED = "Elija al menos una opción"

export const conditionChoiceSchema = z
  .object({ source: z.string(), options: z.array(z.string()) })
  .superRefine((choice, context) => {
    if (choice.source && choice.options.length === 0) context.addIssue({ code: "custom", path: ["options"], message: CONDITION_OPTIONS_REQUIRED })
  })

export const RESPONSE_OPTIONS_REQUIRED = "Escriba al menos una opción."
const RESPONSE_CONDITION_REQUIRED = "Elija al menos una opción para «Mostrar solo si»"

const responseOptionSchema = z.object({ const: z.string(), title: z.string() })
const wholeOrNull = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null)
const inRange = (text: string, max: number): boolean => text.trim() === "" || ((wholeOrNull(text) ?? 0) >= 1 && (wholeOrNull(text) ?? 0) <= max)
const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

type ResponseToolContext = { fixed: boolean; conditional: boolean; current: Pick<ResponseSettings, "minChoices" | "maxChoices"> | null }
type ResponseToolValues = { kind: string; options: unknown[]; minChoices: string; maxChoices: string; scaleMin?: string; scaleMax?: string; minLabel?: string; maxLabel?: string }

const scaleSettings = (values: ResponseToolValues): Partial<Record<ResponseSettingName, unknown>> => ({
  scaleMin: values.scaleMin === undefined ? undefined : wholeOrNull(values.scaleMin) ?? values.scaleMin,
  scaleMax: values.scaleMax === undefined ? undefined : wholeOrNull(values.scaleMax) ?? values.scaleMax,
  minLabel: values.minLabel === undefined ? undefined : collapsedSetting(values.minLabel),
  maxLabel: values.maxLabel === undefined ? undefined : collapsedSetting(values.maxLabel),
})

function scaleError(values: ResponseToolValues): string {
  if (!responseSettingNames(values.kind).includes("scaleMin")) return ""
  const settings = scaleSettings(values)
  for (const name of ["scaleMin", "scaleMax", "minLabel", "maxLabel"] as const) {
    const problem = settings[name] === undefined ? null : scaleSettingProblem(name, settings[name])
    if (problem) return problem
  }
  return ""
}

function responseSettingsError(values: ResponseToolValues, { fixed, current }: ResponseToolContext): string {
  const { kind, options, minChoices, maxChoices } = values
  const count = options.length
  if (fixed) {
    const min = current?.minChoices
    const max = current?.maxChoices
    if (min && min > count) return `Esta respuesta pide elegir al menos ${min}: deje al menos ${optionCount(min)}.`
    if (max && max > count) return `Esta respuesta permite elegir hasta ${max}: deje al menos ${optionCount(max)}.`
    return ""
  }
  const names = responseSettingNames(kind)
  if (names.includes("minChoices") && (minChoices.trim() || maxChoices.trim())) {
    if (count === 0) return "Escriba las opciones antes de fijar cuántas elegir."
    if (!inRange(minChoices, count) || !inRange(maxChoices, count)) return `Cuántas elegir va de 1 a ${count}, el número de opciones.`
    const min = wholeOrNull(minChoices)
    const max = wholeOrNull(maxChoices)
    if (min !== null && max !== null && min > max) return "El mínimo para elegir no puede superar el máximo."
  }
  return scaleError(values)
}

export function responseToolSchema(context: ResponseToolContext) {
  return z
    .object({
      kind: z.string(),
      options: z.array(responseOptionSchema),
      required: z.boolean(),
      help: z.string(),
      minChoices: z.string(),
      maxChoices: z.string(),
      display: z.enum(["lista", "desplegable", "marca"]),
      scaleMin: z.string().optional(),
      scaleMax: z.string().optional(),
      minLabel: z.string().optional(),
      maxLabel: z.string().optional(),
      singleLine: z.boolean().optional(),
      decimals: z.boolean().optional(),
      condition: z.object({ source: z.string(), options: z.array(z.string()) }),
    })
    .superRefine((values, issues) => {
      if (context.fixed && responseHasOptions(values.kind) && values.options.length === 0) issues.addIssue({ code: "custom", path: ["options"], message: RESPONSE_OPTIONS_REQUIRED })
      const settings = responseSettingsError(values, context)
      if (settings) issues.addIssue({ code: "custom", path: ["settings"], message: settings })
      if (context.conditional && values.condition.source && values.condition.options.length === 0) issues.addIssue({ code: "custom", path: ["condition"], message: RESPONSE_CONDITION_REQUIRED })
    })
    .transform((values) => ({
      ...values,
      settings: {
        required: values.required,
        help: values.help,
        minChoices: wholeOrNull(values.minChoices) ?? undefined,
        maxChoices: wholeOrNull(values.maxChoices) ?? undefined,
        display: values.display as ResponseDisplay,
        ...(scaleSettings(values) as Pick<ResponseSettings, "scaleMin" | "scaleMax" | "minLabel" | "maxLabel">),
        ...(values.singleLine === undefined ? {} : { singleLine: values.singleLine }),
        ...(values.decimals === undefined ? {} : { decimals: values.decimals }),
      } satisfies ResponseSettings,
    }))
}

export type ResponseToolValuesInput = z.input<ReturnType<typeof responseToolSchema>>
