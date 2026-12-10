import { z } from "zod"
import { RESPONSE_SCALE_ENDS, RESPONSE_SCALE_STARTS } from "../lib/responseKinds"
import { nodesOfType, type DocumentNode } from "../lib/templateDocument"
import { KEY_PATTERN, TITLE_MAX } from "./template"

export const QUESTION_TYPES = ["corta", "parrafo", "lista", "opciones", "casillas", "desplegable", "numero", "escala", "fecha", "hora", "tabla"] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]
export type ColumnType = Exclude<QuestionType, "tabla" | "lista">
export const COLUMN_TYPES = QUESTION_TYPES.filter((tipo): tipo is ColumnType => tipo !== "tabla" && tipo !== "lista")
export const FORM_KEY_MAX = 120

const PLAIN_TYPES = ["corta", "parrafo", "fecha", "hora"] as const
const CHOICE_TYPES = ["opciones", "casillas", "desplegable"] as const

const keySchema = (owner: string) =>
  z
    .string({ error: `Escriba la clave ${owner}` })
    .min(1, { error: `Escriba la clave ${owner}`, abort: true })
    .max(FORM_KEY_MAX, { error: (issue) => `La clave «${String(issue.input)}» admite hasta ${FORM_KEY_MAX} caracteres` })
    .regex(KEY_PATTERN, { error: (issue) => `La clave «${String(issue.input)}» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos` })

const textSchema = (missing: string, tooLong: string) => z.string({ error: missing }).trim().min(1, missing).max(TITLE_MAX, tooLong)

const settingsError = { error: "Los ajustes de la pregunta no son válidos" }
const limit = z.number(settingsError)
const rangeSettings = z.object({ minimo: limit.optional(), maximo: limit.optional() }, settingsError).optional()
const numberSettings = z.object({ minimo: limit.optional(), maximo: limit.optional(), formato: z.enum(["numero", "horas"], settingsError).optional() }, settingsError).optional()
const choiceSettings = z.object({ opciones: z.array(z.string(settingsError).trim(), settingsError).default([]) }, settingsError).default({ opciones: [] })
const scaleLabel = z.string(settingsError).trim().optional()
const scaleSettings = z.object({ desde: limit, hasta: limit, etiqueta_desde: scaleLabel, etiqueta_hasta: scaleLabel }, settingsError)
const noSettings = z.never({ error: "Este tipo de pregunta no lleva ajustes" }).optional()

const columnBase = {
  clave: keySchema("de la columna"),
  nombre: textSchema("Escriba el nombre de la columna", `El nombre admite hasta ${TITLE_MAX} caracteres`),
  obligatoria: z.boolean({ error: "Indique si la columna es obligatoria" }),
}

const questionBase = {
  clave: keySchema("de la pregunta"),
  nombre: textSchema("Escriba el nombre de la pregunta", `El nombre admite hasta ${TITLE_MAX} caracteres`),
  obligatoria: z.boolean({ error: "Indique si la pregunta es obligatoria" }),
  ayuda: z.string({ error: "Escriba la ayuda o quítela" }).trim().min(1, "Escriba la ayuda o quítela").optional(),
  ia_puede_leer: z.boolean({ error: "Indique si la IA puede leer la pregunta" }),
}

export const formColumnSchema = z.discriminatedUnion(
  "tipo",
  [
    z.object({ ...columnBase, tipo: z.enum(PLAIN_TYPES), ajustes: noSettings }),
    z.object({ ...columnBase, tipo: z.enum(CHOICE_TYPES), ajustes: choiceSettings }),
    z.object({ ...columnBase, tipo: z.literal("numero"), ajustes: numberSettings }),
    z.object({ ...columnBase, tipo: z.literal("escala"), ajustes: scaleSettings }),
  ],
  { error: "Elija un tipo válido para la columna" },
)

const tableSettings = z
  .object({ columnas: z.array(formColumnSchema, settingsError).default([]), filas_minimo: limit.optional(), filas_maximo: limit.optional() }, settingsError)
  .default({ columnas: [] })

type Problem = { path: PropertyKey[]; message: string }
type Item = z.output<typeof formColumnSchema> | FormQuestion

const wholeFrom = (value: number | undefined, from: number) => value === undefined || (Number.isInteger(value) && value >= from)

const limitProblems = (low: number | undefined, high: number | undefined, keys: [string, string], subject: string, whole: boolean): Problem[] => {
  const problems: Problem[] = []
  if (whole && !wholeFrom(low, 0)) problems.push({ path: ["ajustes", keys[0]], message: `El mínimo de ${subject} debe ser un número entero desde 0` })
  if (whole && !wholeFrom(high, 1)) problems.push({ path: ["ajustes", keys[1]], message: `El máximo de ${subject} debe ser un número entero desde 1` })
  if (problems.length === 0 && low !== undefined && high !== undefined && low > high) problems.push({ path: ["ajustes", keys[0]], message: `El mínimo de ${subject} no puede ser mayor que el máximo` })
  return problems
}

const choiceProblems = (opciones: string[], label: string): Problem[] => {
  if (opciones.length === 0) return [{ path: ["ajustes", "opciones"], message: `Agregue al menos una opción en ${label}` }]
  return opciones.flatMap((opcion, index): Problem[] => {
    if (opcion === "") return [{ path: ["ajustes", "opciones", index], message: `Escriba el texto de cada opción de ${label}` }]
    return opciones.indexOf(opcion) < index ? [{ path: ["ajustes", "opciones", index], message: `La opción «${opcion}» está repetida en ${label}` }] : []
  })
}

const scaleProblems = (desde: number, hasta: number, label: string): Problem[] => [
  ...(RESPONSE_SCALE_STARTS.includes(desde) ? [] : [{ path: ["ajustes", "desde"], message: `La escala de ${label} empieza en 0 o en 1` }]),
  ...(Number.isInteger(hasta) && hasta >= RESPONSE_SCALE_ENDS.from && hasta <= RESPONSE_SCALE_ENDS.to
    ? []
    : [{ path: ["ajustes", "hasta"], message: `La escala de ${label} termina en un número del ${RESPONSE_SCALE_ENDS.from} al ${RESPONSE_SCALE_ENDS.to}` }]),
]

const settingsProblems = (item: Item, label: string): Problem[] => {
  switch (item.tipo) {
    case "lista":
      return limitProblems(item.ajustes?.minimo, item.ajustes?.maximo, ["minimo", "maximo"], label, true)
    case "numero":
      return limitProblems(item.ajustes?.minimo, item.ajustes?.maximo, ["minimo", "maximo"], label, false)
    case "opciones":
    case "casillas":
    case "desplegable":
      return choiceProblems(item.ajustes.opciones, label)
    case "escala":
      return scaleProblems(item.ajustes.desde, item.ajustes.hasta, label)
    case "tabla": {
      const { columnas, filas_minimo, filas_maximo } = item.ajustes
      const columnProblems = columnas.flatMap((column, index) => [
        ...(columnas.findIndex((other) => other.clave === column.clave) < index
          ? [{ path: ["clave"], message: `La clave «${column.clave}» está repetida en ${label}` }]
          : []),
        ...settingsProblems(column, `«${item.nombre || item.clave} › ${column.nombre || column.clave}»`),
      ].map((problem) => ({ ...problem, path: ["ajustes", "columnas", index, ...problem.path] })))
      return [
        ...(columnas.length === 0 ? [{ path: ["ajustes", "columnas"], message: `Agregue al menos una columna en ${label}` }] : []),
        ...columnProblems,
        ...limitProblems(filas_minimo, filas_maximo, ["filas_minimo", "filas_maximo"], `filas de ${label}`, true),
      ]
    }
    default:
      return []
  }
}

export const formQuestionSchema = z
  .discriminatedUnion(
    "tipo",
    [
      z.object({ ...questionBase, tipo: z.enum(PLAIN_TYPES), ajustes: noSettings }),
      z.object({ ...questionBase, tipo: z.literal("lista"), ajustes: rangeSettings }),
      z.object({ ...questionBase, tipo: z.enum(CHOICE_TYPES), ajustes: choiceSettings }),
      z.object({ ...questionBase, tipo: z.literal("numero"), ajustes: numberSettings }),
      z.object({ ...questionBase, tipo: z.literal("escala"), ajustes: scaleSettings }),
      z.object({ ...questionBase, tipo: z.literal("tabla"), ajustes: tableSettings }),
    ],
    { error: "Elija un tipo de pregunta válido" },
  )
  .superRefine((question, context) => {
    for (const problem of settingsProblems(question, `«${question.nombre || question.clave}»`)) context.addIssue({ code: "custom", path: problem.path, message: problem.message })
  })

export const formSectionSchema = z.object({
  clave: keySchema("de la sección"),
  titulo: textSchema("Escriba el título de la sección", `El título admite hasta ${TITLE_MAX} caracteres`),
  preguntas: z.array(formQuestionSchema, { error: "Las preguntas de la sección no son válidas" }),
})

export const templateFormSchema = z
  .object({ secciones: z.array(formSectionSchema, { error: "Las secciones del formulario no son válidas" }) }, { error: "El formulario no es válido" })
  .superRefine((form, context) => {
    const repeated = (path: PropertyKey[], clave: string) => context.addIssue({ code: "custom", path, message: `La clave «${clave}» está repetida` })
    const sections = new Set<string>()
    const questions = new Set<string>()
    form.secciones.forEach((section, sectionIndex) => {
      if (sections.has(section.clave)) repeated(["secciones", sectionIndex, "clave"], section.clave)
      sections.add(section.clave)
      section.preguntas.forEach((question, questionIndex) => {
        if (questions.has(question.clave)) repeated(["secciones", sectionIndex, "preguntas", questionIndex, "clave"], question.clave)
        questions.add(question.clave)
      })
    })
  })

export type TemplateForm = z.output<typeof templateFormSchema>
export type FormSection = z.output<typeof formSectionSchema>
export type FormQuestion = z.output<typeof formQuestionSchema>
export type FormColumn = z.output<typeof formColumnSchema>

export const formQuestions = (form: TemplateForm): { section: FormSection; question: FormQuestion }[] =>
  form.secciones.flatMap((section) => section.preguntas.map((question) => ({ section, question })))

export const VARIABLE_NODE = "variable"
export const VARIABLE_ORIGINS = ["formulario", "sistema"] as const
export type VariableOrigin = (typeof VARIABLE_ORIGINS)[number]
export type DocumentVariable = { origen: VariableOrigin; clave: string }

const variableAttrsSchema = z.object({ origen: z.enum(VARIABLE_ORIGINS), clave: z.string().max(FORM_KEY_MAX).regex(KEY_PATTERN) })
const attrValue = z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.number()), z.array(z.string()), z.record(z.string(), z.unknown()), z.array(z.record(z.string(), z.unknown()))])
const nodeError = { error: "El documento no es válido" }

export const documentNodeSchema: z.ZodType<DocumentNode> = z
  .looseObject({
    type: z.string(nodeError).min(1, nodeError),
    text: z.string(nodeError).optional(),
    attrs: z.record(z.string(), attrValue, nodeError).optional(),
    marks: z.array(z.looseObject({ type: z.string(nodeError), attrs: z.record(z.string(), z.union([z.string(), z.number(), z.null()]), nodeError).optional() }, nodeError), nodeError).optional(),
    get content() {
      return z.array(documentNodeSchema, nodeError).optional()
    },
  }, nodeError)
  .superRefine((node, context) => {
    if (node.type === VARIABLE_NODE && !variableAttrsSchema.safeParse(node.attrs).success) {
      context.addIssue({ code: "custom", path: ["attrs"], message: "Cada variable debe indicar su origen, formulario o sistema, y una clave válida" })
    }
  })

export const templateDocumentSchema = z.looseObject({ type: z.literal("doc", nodeError), content: z.array(documentNodeSchema, nodeError) }, nodeError)

export type TemplateDocument = z.output<typeof templateDocumentSchema>

export const documentVariables = (doc: DocumentNode): DocumentVariable[] => {
  const variables: DocumentVariable[] = []
  for (const node of nodesOfType(doc, VARIABLE_NODE)) {
    const attrs = variableAttrsSchema.safeParse(node.attrs)
    if (attrs.success && !variables.some((variable) => variable.origen === attrs.data.origen && variable.clave === attrs.data.clave)) variables.push(attrs.data)
  }
  return variables
}

export const validateDocument = (doc: DocumentNode, form: TemplateForm, systemKeys: readonly string[]): string[] => {
  const formKeys = new Set(formQuestions(form).map(({ question }) => question.clave))
  return documentVariables(doc).flatMap(({ origen, clave }) => {
    if (origen === "formulario") return formKeys.has(clave) ? [] : [`La variable «${clave}» no existe en el formulario`]
    return systemKeys.includes(clave) ? [] : [`La variable «${clave}» no existe en los datos del sistema`]
  })
}
