import { z } from "zod"
import { LIST_MAX_ENTRIES, numberLimit, RESPONSE_SCALE_ENDS, RESPONSE_SCALE_STARTS, TEXT_RULES, TEXT_RULE_MESSAGE_LENGTH, TEXT_RULE_VALUE_LENGTH, textRuleProblem } from "../lib/responseKinds"
import { CONDITION_RULES_MAX, CONDITION_TESTS, TESTS_OF, comparesNumbers, takesOptions, takesValue, type Condition, type ConditionRule, type ConditionSourceKind } from "../lib/conditions"
import { isTable, responseId, tableResponses } from "../lib/responseTable"
import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "../lib/templateDocument"
import { KEY_PATTERN, TITLE_MAX } from "./template"

export const QUESTION_TYPES = ["corta", "parrafo", "lista", "casillas", "desplegable", "numero", "escala", "fecha", "hora", "tabla"] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]
export const FORM_KEY_MAX = 120

const PLAIN_TYPES = ["fecha", "hora"] as const
const CHOICE_TYPES = ["casillas", "desplegable"] as const
const EARLIER_CHOICE = "opciones"
const EARLIER_RULE = "patron"

const keySchema = (owner: string) =>
  z
    .string({ error: `Escriba la clave ${owner}` })
    .min(1, { error: `Escriba la clave ${owner}`, abort: true })
    .max(FORM_KEY_MAX, { error: (issue) => `La clave «${String(issue.input)}» admite hasta ${FORM_KEY_MAX} caracteres` })
    .regex(KEY_PATTERN, { error: (issue) => `La clave «${String(issue.input)}» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos` })
    .refine((key) => !(key in {}), { error: (issue) => `La clave «${String(issue.input)}» está reservada. Use otra` })

const textSchema = (missing: string, tooLong: string) => z.string({ error: missing }).trim().min(1, missing).max(TITLE_MAX, tooLong)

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

const settingsError = { error: "Los ajustes de la pregunta no son válidos" }
const limit = z.number(settingsError)
const rangeSettings = z.object({ minimo: limit.optional(), maximo: limit.optional() }, settingsError).optional()
/** A limit no answer could follow (negative or with more than 2 decimals) is read as no limit, everywhere the same. */
const withUsableLimits = (raw: unknown): unknown =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).filter(([key, value]) => (key !== "minimo" && key !== "maximo") || typeof value !== "number" || numberLimit(value)))
    : raw
const numberSettings = z.preprocess(withUsableLimits, z.object({ minimo: limit.optional(), maximo: limit.optional(), decimales: z.boolean(settingsError).optional() }, settingsError).optional()).optional()
const choiceSettings = z.object({ opciones: z.array(z.string(settingsError).trim(), settingsError).default([]) }, settingsError).default({ opciones: [] })
const scaleLabel = z.string(settingsError).trim().optional()
const scaleSettings = z.object({ desde: limit, hasta: limit, etiqueta_desde: scaleLabel, etiqueta_hasta: scaleLabel }, settingsError)
const tableSettings = z.object({ cuadricula: documentNodeSchema.refine(isTable, { ...settingsError, abort: true }) }, { error: "Dibuje la tabla antes de guardarla" })
const onlyText = (text: DocumentNode) => [RESPONSE_NODE, VARIABLE_NODE].every((type) => nodesOfType(text, type).length === 0)
const textSettings = z.object({ texto_inicial: templateDocumentSchema.refine(onlyText, "El texto inicial solo lleva texto").optional() }, settingsError).optional()
const validationSettings = z.strictObject({ validacion: z.object({ regla: z.enum(TEXT_RULES.map((rule) => rule.id) as [string, ...string[]], "Elija la regla de la respuesta"), valor: z.string(settingsError).trim().max(TEXT_RULE_VALUE_LENGTH, settingsError).optional(), mensaje: z.string(settingsError).trim().max(TEXT_RULE_MESSAGE_LENGTH, settingsError).optional() }, settingsError).optional() }, settingsError).optional()
const noSettings = z.never({ error: "Este tipo de pregunta no lleva ajustes" }).optional()

const conditionError = { error: "Elija cuándo se muestra la pregunta" }
const conditionSchema = z.object({ pregunta: keySchema("de la pregunta"), opciones: z.array(z.string(conditionError), conditionError).min(1, conditionError) }, conditionError)

const ruleError = { error: "Complete la regla de la condición" }
const conditionRuleSchema = z.object({
  pregunta: keySchema("de la pregunta").optional(),
  dato: keySchema("del dato").optional(),
  prueba: z.enum(CONDITION_TESTS, ruleError),
  opciones: z.array(z.string(ruleError), ruleError).optional(),
  valor: z.string(ruleError).trim().max(200, ruleError).optional(),
}, ruleError).refine((rule) => (rule.pregunta === undefined) !== (rule.dato === undefined), { ...ruleError, abort: true })
const conditionsSchema = z.object({ union: z.enum(["y", "o"], ruleError), reglas: z.array(conditionRuleSchema, ruleError).min(1, ruleError).max(CONDITION_RULES_MAX, { error: `Una condición lleva hasta ${CONDITION_RULES_MAX} reglas` }) }, ruleError)

const questionBase = {
  clave: keySchema("de la pregunta"),
  nombre: textSchema("Escriba el nombre de la pregunta", `El nombre admite hasta ${TITLE_MAX} caracteres`),
  obligatoria: z.boolean({ error: "Indique si la pregunta es obligatoria" }),
  ayuda: z.string({ error: "Escriba la ayuda o quítela" }).trim().min(1, "Escriba la ayuda o quítela").optional(),
  mostrar_si: conditionSchema.optional(),
  condiciones: conditionsSchema.optional(),
}

type Problem = { path: PropertyKey[]; message: string }

const wholeFrom = (value: number | undefined, from: number) => value === undefined || (Number.isInteger(value) && value >= from)

const limitProblems = (low: number | undefined, high: number | undefined, keys: [string, string], subject: string, whole: boolean): Problem[] => {
  const problems: Problem[] = []
  if (whole && !wholeFrom(low, 0)) problems.push({ path: ["ajustes", keys[0]], message: `El mínimo de ${subject} debe ser un número entero desde 0` })
  if (whole && !wholeFrom(high, 1)) problems.push({ path: ["ajustes", keys[1]], message: `El máximo de ${subject} debe ser un número entero desde 1` })
  if (whole && Math.max(low ?? 0, high ?? 0) > LIST_MAX_ENTRIES) problems.push({ path: ["ajustes", keys[1]], message: `El máximo de ${subject} no puede pasar de ${LIST_MAX_ENTRIES}` })
  if (problems.length === 0 && low !== undefined && high !== undefined && low > high) problems.push({ path: ["ajustes", keys[0]], message: `El mínimo de ${subject} no puede ser mayor que el máximo` })
  return problems
}

const MOST_OPTIONS = 500

const choiceProblems = (opciones: string[], label: string): Problem[] => {
  if (opciones.length === 0) return [{ path: ["ajustes", "opciones"], message: `Agregue al menos una opción en ${label}` }]
  if (opciones.length > MOST_OPTIONS) return [{ path: ["ajustes", "opciones"], message: `Use hasta ${MOST_OPTIONS} opciones en ${label}` }]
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

const written = (table: DocumentNode): boolean => nodesOfType(table, "text").some(({ text }) => (text ?? "").trim() !== "")

const tableProblems = (table: DocumentNode, label: string): Problem[] => {
  const cells = tableResponses(table)
  const keys = cells.map(responseId)
  const problem = (message: string): Problem[] => [{ path: ["ajustes", "cuadricula"], message }]
  if (cells.length === 0) return written(table) ? [] : problem(`Elija al menos una celda que llene el docente en ${label}`)
  return keys.some((key) => key === "") || new Set(keys).size < keys.length ? problem(`Cada celda que llena el docente en ${label} lleva su propia clave`) : []
}

const settingsProblems = (item: FormQuestion, label: string): Problem[] => {
  switch (item.tipo) {
    case "corta": {
      const rule = item.ajustes?.validacion
      const problem = rule ? textRuleProblem(rule.regla, rule.valor) : null
      return problem ? [{ path: ["ajustes", "validacion", "valor"], message: `${problem.replace(/\.$/, "")} en ${label}` }] : []
    }
    case "lista":
      return limitProblems(item.ajustes?.minimo, item.ajustes?.maximo, ["minimo", "maximo"], label, true)
    case "numero":
      return limitProblems(item.ajustes?.minimo, item.ajustes?.maximo, ["minimo", "maximo"], label, false)
    case "casillas":
    case "desplegable":
      return [...choiceProblems(item.ajustes.opciones, label)]
    case "escala":
      return scaleProblems(item.ajustes.desde, item.ajustes.hasta, label)
    case "tabla":
      return tableProblems(item.ajustes.cuadricula, label)
    default:
      return []
  }
}

const questionTypeSchema = z
  .discriminatedUnion(
    "tipo",
    [
      z.object({ ...questionBase, tipo: z.enum(PLAIN_TYPES), ajustes: noSettings }),
      z.object({ ...questionBase, tipo: z.literal("corta"), ajustes: validationSettings }),
      z.object({ ...questionBase, tipo: z.literal("parrafo"), ajustes: textSettings }),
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

const withCurrentShape = (raw: unknown): unknown => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const { tipo, ajustes } = raw as { tipo?: unknown; ajustes?: { validacion?: { regla?: unknown } } }
  if (tipo === EARLIER_CHOICE) return { ...raw, tipo: "desplegable" }
  if (tipo === "corta" && ajustes?.validacion?.regla === EARLIER_RULE) return Object.fromEntries(Object.entries(raw).filter(([key]) => key !== "ajustes"))
  return raw
}

/** «Elegir una» used to be saved as two types; both are read as `desplegable`, so neither counts as a change of the form. */
export const formQuestionSchema = z.preprocess(withCurrentShape, questionTypeSchema)

export const formSectionSchema = z.object({
  clave: keySchema("de la sección"),
  titulo: textSchema("Escriba el título de la sección", `El título admite hasta ${TITLE_MAX} caracteres`),
  ia_puede_leer: z.boolean({ error: "Indique si la IA puede leer la sección" }).default(true),
  descripcion: z.string({ error: "Escriba la descripción de la sección o quítela" }).trim().min(1, "Escriba la descripción de la sección o quítela").max(300, "La descripción de la sección admite hasta 300 caracteres").optional(),
  preguntas: z.array(formQuestionSchema, { error: "Las preguntas de la sección no son válidas" }),
})

export const conditionSourceKind = (question: FormQuestion): ConditionSourceKind | null => {
  switch (question.tipo) {
    case "desplegable":
    case "casillas":
      return "opciones"
    case "corta":
      return "texto"
    case "numero":
    case "escala":
      return "numero"
    default:
      return null
  }
}

const choicesOf = (question: FormQuestion): string[] | null => (question.tipo === "desplegable" || question.tipo === "casillas" ? question.ajustes.opciones : null)

/** The condition of a question as one list of rules, whether it was saved in the old `mostrar_si` shape or in `condiciones`. */
export const questionCondition = (question: FormQuestion): Condition | null => {
  if (question.condiciones !== undefined) return { union: question.condiciones.union, reglas: question.condiciones.reglas }
  if (question.mostrar_si !== undefined) return { union: "o", reglas: [{ pregunta: question.mostrar_si.pregunta, prueba: "es", opciones: question.mostrar_si.opciones }] }
  return null
}

/** Whether some question of the form shows according to a system datum. */
export const usesSystemData = (form: TemplateForm): boolean => formQuestions(form).some(({ question }) => questionCondition(question)?.reglas.some((rule) => rule.dato !== undefined) === true)

const datumProblem = (rule: ConditionRule, nombre: string): string | null => {
  if (takesOptions(rule.prueba)) return `«${nombre}» usa una comparación que un dato del sistema no admite`
  if (!takesValue(rule.prueba)) return null
  const valor = (rule.valor ?? "").trim()
  if (valor === "") return `Escriba con qué se compara el dato para mostrar «${nombre}»`
  return comparesNumbers(rule.prueba) && Number.isNaN(Number(valor.replace(",", "."))) ? `Escriba un número para comparar el dato en «${nombre}»` : null
}

const conditionProblem = (question: FormQuestion, earlier: Map<string, FormQuestion>): string | null => {
  const { nombre } = question
  if (question.mostrar_si !== undefined && question.condiciones !== undefined) return `«${nombre}» tiene dos condiciones; deje solo una`
  const condition = questionCondition(question)
  if (condition === null) return null
  for (const rule of condition.reglas) {
    if (rule.dato !== undefined) {
      const problem = datumProblem(rule, nombre)
      if (problem !== null) return problem
      continue
    }
    const source = earlier.get(rule.pregunta ?? "")
    const kind = source === undefined ? null : conditionSourceKind(source)
    if (source === undefined || kind === null) return `«${nombre}» se muestra según una pregunta${takesOptions(rule.prueba) ? " con opciones" : ""} que ya no está antes`
    if (takesOptions(rule.prueba) && kind !== "opciones") return `«${nombre}» se muestra según una pregunta con opciones que ya no está antes`
    if (!TESTS_OF[kind].includes(rule.prueba)) return `«${nombre}» usa una comparación que «${source.nombre}» no admite`
    if (takesOptions(rule.prueba)) {
      const options = choicesOf(source) ?? []
      if (question.mostrar_si === undefined && (!rule.opciones || rule.opciones.length === 0)) return `Elija las opciones con que se muestra «${nombre}»`
      if (!(rule.opciones ?? []).every((option) => options.includes(option))) return `«${nombre}» se muestra según una opción que ya no existe`
    } else if (takesValue(rule.prueba) && (rule.valor ?? "").trim() === "") return `Escriba con qué se compara «${source.nombre}» para mostrar «${nombre}»`
    else if (takesValue(rule.prueba) && kind === "numero" && Number.isNaN(Number((rule.valor ?? "").replace(",", ".")))) return `Escriba un número para comparar «${source.nombre}» en «${nombre}»`
  }
  return null
}

export const templateFormSchema = z
  .object({ secciones: z.array(formSectionSchema, { error: "Las secciones del formulario no son válidas" }) }, { error: "El formulario no es válido" })
  .superRefine((form, context) => {
    const repeated = (path: PropertyKey[], clave: string) => context.addIssue({ code: "custom", path, message: `La clave «${clave}» está repetida` })
    const sections = new Set<string>()
    const questions = new Map<string, FormQuestion>()
    form.secciones.forEach((section, sectionIndex) => {
      if (sections.has(section.clave)) repeated(["secciones", sectionIndex, "clave"], section.clave)
      sections.add(section.clave)
      section.preguntas.forEach((question, questionIndex) => {
        if (questions.has(question.clave)) repeated(["secciones", sectionIndex, "preguntas", questionIndex, "clave"], question.clave)
        const problem = conditionProblem(question, questions)
        if (problem !== null) context.addIssue({ code: "custom", path: ["secciones", sectionIndex, "preguntas", questionIndex, question.condiciones === undefined ? "mostrar_si" : "condiciones"], message: problem })
        questions.set(question.clave, question)
      })
    })
  })

export type TemplateForm = z.output<typeof templateFormSchema>
export type FormSection = z.output<typeof formSectionSchema>
export type FormQuestion = z.output<typeof formQuestionSchema>

export const formQuestions = (form: TemplateForm): { section: FormSection; question: FormQuestion }[] =>
  form.secciones.flatMap((section) => section.preguntas.map((question) => ({ section, question })))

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
