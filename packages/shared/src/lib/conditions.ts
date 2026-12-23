export const CONDITION_TESTS = ["es", "no_es", "contiene", "no_contiene", "igual", "distinta", "mayor", "menor", "mayor_igual", "menor_igual", "vacia", "no_vacia"] as const
export type ConditionTest = (typeof CONDITION_TESTS)[number]

export const CONDITION_TEST_LABELS: Record<ConditionTest, string> = {
  es: "es",
  no_es: "no es",
  contiene: "contiene",
  no_contiene: "no contiene",
  igual: "es igual a",
  distinta: "es distinta de",
  mayor: "es mayor que",
  menor: "es menor que",
  mayor_igual: "es mayor o igual que",
  menor_igual: "es menor o igual que",
  vacia: "está vacía",
  no_vacia: "no está vacía",
}

export type ConditionSourceKind = "opciones" | "texto" | "numero"

export const TESTS_OF: Record<ConditionSourceKind, ConditionTest[]> = {
  opciones: ["es", "no_es", "vacia", "no_vacia"],
  texto: ["contiene", "no_contiene", "igual", "distinta", "vacia", "no_vacia"],
  numero: ["igual", "distinta", "mayor", "menor", "mayor_igual", "menor_igual", "vacia", "no_vacia"],
}

const EMPTY_TESTS: ConditionTest[] = ["vacia", "no_vacia"]

/** The comparisons a system datum admits: a missing number counts as 0, so asking whether it is empty makes no sense. */
export const testsOfDatum = (numeric: boolean): ConditionTest[] => (numeric ? TESTS_OF.numero.filter((test) => !EMPTY_TESTS.includes(test)) : TESTS_OF.texto)

const NUMBER_TESTS: ConditionTest[] = TESTS_OF.numero.filter((test) => !TESTS_OF.texto.includes(test))
export const comparesNumbers = (test: ConditionTest): boolean => NUMBER_TESTS.includes(test)

const SYSTEM_SOURCE = "sistema:"
/** A system datum as the source of a rule: it travels in `response` with this prefix, which no answer id can have. */
export const systemSource = (dato: string): string => `${SYSTEM_SOURCE}${dato}`
export const systemDatum = (response: string): string | null => (response.startsWith(SYSTEM_SOURCE) ? response.slice(SYSTEM_SOURCE.length) : null)

export const takesOptions = (test: ConditionTest): boolean => test === "es" || test === "no_es"
export const takesValue = (test: ConditionTest): boolean => test !== "vacia" && test !== "no_vacia" && !takesOptions(test)

/** One rule over one earlier question (`pregunta`, the key of the form question) or over one system datum (`dato`, the key of its variable). */
export type ConditionRule = { pregunta?: string; dato?: string; prueba: ConditionTest; opciones?: string[]; valor?: string }
export type Condition = { union: "y" | "o"; reglas: ConditionRule[] }

export const CONDITION_RULES_MAX = 10

const numberOf = (value: unknown): number | null => {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim().replace(",", ".") : ""
  return text === "" || Number.isNaN(Number(text)) ? null : Number(text)
}

const written = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" ? String(value) : "")
const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)
const sameText = (left: string, right: string): boolean => left.trim().toLocaleLowerCase("es") === right.trim().toLocaleLowerCase("es")

export const ruleHolds = (rule: ConditionRule, held: unknown): boolean => {
  const { prueba, opciones = [], valor = "" } = rule
  const value = rule.dato !== undefined && TESTS_OF.numero.includes(prueba) && takesValue(prueba) && isEmpty(held) && numberOf(valor) !== null ? 0 : held
  if (prueba === "vacia") return isEmpty(value)
  if (prueba === "no_vacia") return !isEmpty(value)
  if (prueba === "es" || prueba === "no_es") {
    const chosen = (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === "string")
    const match = chosen.some((item) => opciones.includes(item))
    return prueba === "es" ? match : !match
  }
  if (prueba === "contiene") return written(value).toLocaleLowerCase("es").includes(valor.trim().toLocaleLowerCase("es")) && valor.trim() !== ""
  if (prueba === "no_contiene") return !written(value).toLocaleLowerCase("es").includes(valor.trim().toLocaleLowerCase("es")) || valor.trim() === ""
  const left = numberOf(value)
  const right = numberOf(valor)
  if (left === null || right === null) return prueba === "igual" ? sameText(written(value), valor) : prueba === "distinta" ? !sameText(written(value), valor) : false
  switch (prueba) {
    case "igual":
      return left === right
    case "distinta":
      return left !== right
    case "mayor":
      return left > right
    case "menor":
      return left < right
    case "mayor_igual":
      return left >= right
    default:
      return left <= right
  }
}

export const conditionHolds = (condition: Condition, valueOf: (pregunta: string) => unknown): boolean =>
  condition.union === "o" ? condition.reglas.some((rule) => ruleHolds(rule, valueOf(rule.pregunta ?? ""))) : condition.reglas.every((rule) => ruleHolds(rule, valueOf(rule.pregunta ?? "")))

/** The rule of the old «se muestra si la respuesta es una de estas opciones» form, as a one-rule condition. */
export const simpleCondition = (pregunta: string, opciones: string[]): Condition => ({ union: "o", reglas: [{ pregunta, prueba: "es", opciones }] })

/** A condition that only says «the answer is one of these options» can be stored in the old `mostrar_si` shape. */
export const asSimple = (condition: Condition): { pregunta: string; opciones: string[] } | null => {
  const [rule] = condition.reglas
  return condition.reglas.length === 1 && rule?.pregunta !== undefined && rule.prueba === "es" && (rule.opciones?.length ?? 0) > 0 ? { pregunta: rule.pregunta, opciones: rule.opciones! } : null
}

/** A rule as it travels in a document: `response` is the id of the answer it looks at, or `sistema:` and the key of a system datum. */
export type RuntimeRule = { response: string; test: ConditionTest; options?: string[]; value?: string }
/** The old form (`response` + `options`) stays valid; richer conditions add `union` and `rules`, and keep the first rule's `response` and `options` for readers that only know the old one. */
export type RuntimeCondition = { response: string; options: string[]; union?: "y" | "o"; rules?: RuntimeRule[] }

export const isRuntimeTest = (value: unknown): value is ConditionTest => typeof value === "string" && (CONDITION_TESTS as readonly string[]).includes(value)

export const runtimeRulesOf = (condition: RuntimeCondition): RuntimeRule[] => condition.rules ?? [{ response: condition.response, test: "es", options: condition.options }]

export const runtimeHolds = (condition: RuntimeCondition, valueOf: (response: string) => unknown): boolean => {
  const rules = runtimeRulesOf(condition).map((rule): [ConditionRule, string] => {
    const dato = systemDatum(rule.response)
    return [{ ...(dato === null ? { pregunta: rule.response } : { dato }), prueba: rule.test, opciones: rule.options, valor: rule.value }, rule.response]
  })
  const holds = (entry: [ConditionRule, string]): boolean => ruleHolds(entry[0], valueOf(entry[1]))
  return condition.union === "o" || condition.rules === undefined ? rules.some(holds) : rules.every(holds)
}

/** The first rule is the one the old shape describes: `es` with its options, or no options at all for any other comparison. */
export const toRuntime = (condition: Condition, responseOf: (pregunta: string) => string): RuntimeCondition => {
  const sourceOf = (rule: ConditionRule): string => (rule.dato === undefined ? responseOf(rule.pregunta ?? "") : systemSource(rule.dato))
  const rules = condition.reglas.map((rule): RuntimeRule => ({ response: sourceOf(rule), test: rule.prueba, ...(rule.opciones ? { options: rule.opciones } : {}), ...(rule.valor !== undefined ? { value: rule.valor } : {}) }))
  const simple = asSimple(condition)
  if (simple) return { response: responseOf(simple.pregunta), options: simple.opciones }
  return { response: rules[0]!.response, options: rules[0]!.options ?? [], union: condition.union, rules }
}

/** The system data as the answers a condition starts from. */
export const systemAnswers = (data: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(data).map(([dato, value]) => [systemSource(dato), value]))

/** Reads a condition that came from a document, dropping what is malformed; null when nothing usable is left. */
export const runtimeOf = (raw: unknown): RuntimeCondition | null => {
  const value = raw as Partial<RuntimeCondition> | null | undefined
  if (!value || typeof value.response !== "string" || !Array.isArray(value.options)) return null
  const options = value.options.filter((option): option is string => typeof option === "string")
  if (!Array.isArray(value.rules)) return { response: value.response, options }
  const rules = value.rules.flatMap((rule): RuntimeRule[] => {
    const item = rule as Partial<RuntimeRule> | null
    if (!item || typeof item.response !== "string" || !isRuntimeTest(item.test)) return []
    return [{ response: item.response, test: item.test, ...(Array.isArray(item.options) ? { options: item.options.filter((option): option is string => typeof option === "string") } : {}), ...(typeof item.value === "string" ? { value: item.value } : {}) }]
  })
  return rules.length > 0 ? { response: value.response, options, union: value.union === "y" ? "y" : "o", rules } : { response: value.response, options }
}
