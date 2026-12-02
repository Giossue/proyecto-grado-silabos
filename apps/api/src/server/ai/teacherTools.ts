import { isPhpArray, list, record, type PhpRecord } from "../configuration/phpValues"
import type { AiToolCall, AiToolSpec } from "./gateway"
import { strLimit } from "./php"
import { applyToTarget, proposalText, sendable, type AssistantSnapshot, type AssistantTarget, type ReadableField, type TargetKind } from "./teacherContext"
import { curriculumView } from "./teacherCurriculum"
import { MAX_HITS } from "./teacherDocuments"
import { toolError, toolFinish, toolOk, ANSWER, type ToolResult } from "./templateTools"

const FIELD_CHARACTERS = 20000
const CUT = "\n[texto recortado]"
const MAX_KEYS = 20
const MAX_PROPOSALS = 6
const MESSAGE_CHARACTERS = 4000
const BASIS_CHARACTERS = 600
const OPTION_CHARACTERS = 1000
const TARGET_KINDS: Record<TargetKind, string> = { campo: "campo completo", espacio: "espacio", entrada: "entrada de lista" }

export type ProposalTarget = { kind: TargetKind; space: number | null; fieldKey: string; fieldLabel: string }
export type OfferedProposal = { fieldId: string; target: ProposalTarget; text: string; basis: string }

export type TeacherToolSession = { snapshot: AssistantSnapshot; read: Set<string>; delivered: ReadonlySet<string>; proposals: OfferedProposal[] }

export type TeacherTool = { spec: AiToolSpec; run(args: PhpRecord, session: TeacherToolSession): ToolResult | Promise<ToolResult> }

const object = (properties: PhpRecord) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false })
const items = (value: unknown): unknown[] | null => (isPhpArray(value) && Object.keys(value).every((key, index) => key === String(index)) ? list(value) : null)
const cut = (text: string, limit: number): string => [...text].slice(0, limit).join("")
const tooLong = (readable: ReadableField): boolean => [...readable.text].length > FIELD_CHARACTERS

export function offeredTargets(readable: ReadableField): AssistantTarget[] {
  return tooLong(readable) ? readable.targets.filter((target) => target.kind !== "campo") : readable.targets
}

function fieldView(readable: ReadableField): PhpRecord {
  return {
    clave: readable.field.key,
    seccion: readable.sectionTitle,
    nombre: readable.label,
    ...(readable.help === null ? {} : { ayuda: readable.help }),
    contenido: tooLong(readable) ? cut(readable.text, FIELD_CHARACTERS) + CUT : readable.text,
    ...(readable.rules.length === 0 ? {} : { reglas: readable.rules }),
    ...(readable.options.length === 0
      ? {}
      : { opciones_coordinacion: readable.options.map((found) => ({ para: found.label, opciones: found.options.map((option) => cut(option, OPTION_CHARACTERS)) })) }),
    destinos: offeredTargets(readable)
      .filter((target) => target.entry?.listed !== false)
      .map((target) => ({
        destino: target.name,
        tipo: TARGET_KINDS[target.kind],
        ...(target.kind === "campo" ? {} : { texto_actual: cut(target.text, FIELD_CHARACTERS) }),
        maximo_caracteres: target.maxCharacters,
      })),
  }
}

const readFields: TeacherTool = {
  spec: {
    name: "leer_campos",
    description: "Muestra el contenido actual y los destinos de propuesta de uno o varios campos del sílabo.",
    parameters: object({ claves: { type: "array", items: { type: "string" }, description: "Claves tal como aparecen en la lista del pedido." } }),
  },
  run(args, session) {
    const asked = items(args.claves)
    if (asked === null || asked.length === 0 || asked.length > MAX_KEYS) return toolError(`«claves» debe ser una lista de 1 a ${MAX_KEYS} claves.`)
    const wanted = [...new Set(asked)]
    const found = wanted.flatMap((key) => session.snapshot.fields.filter((readable) => readable.field.key === key))
    if (found.length === 0) return toolError("Ninguna de esas claves está disponible. Use las claves de la lista del pedido.")
    for (const readable of found) session.read.add(readable.field.id)
    return toolOk({ campos: found.map(fieldView), ...(wanted.length > found.length ? { claves_no_disponibles: wanted.length - found.length } : {}) })
  },
}

const readCurriculum: TeacherTool = {
  spec: {
    name: "leer_malla",
    description: "Muestra la malla de la carrera de esta asignatura: asignaturas por ciclo con código, créditos, horas, prerrequisitos y de cuáles es prerrequisito.",
    parameters: object({ ciclo: { type: "integer", description: "Ciclo que quiere ver; 0 para toda la malla." } }),
  },
  run(args, session) {
    const curriculum = session.snapshot.curriculum
    if (curriculum === null) return toolError("La malla de esta asignatura no está disponible.")
    const cycle = args.ciclo ?? 0
    if (typeof cycle !== "number" || !Number.isInteger(cycle) || cycle < 0 || cycle > curriculum.cycles) return toolError(`«ciclo» debe ser un número entero de 0 a ${curriculum.cycles}.`)
    return toolOk(curriculumView(curriculum, cycle === 0 ? null : cycle))
  },
}

const QUERY_CHARACTERS = 200

const searchDocuments: TeacherTool = {
  spec: {
    name: "buscar_en_documentos",
    description: `Busca en los documentos de apoyo que subió Coordinación para la carrera y devuelve hasta ${MAX_HITS} fragmentos con su documento y página.`,
    parameters: object({ consulta: { type: "string", description: "Palabras clave en español, por ejemplo «evaluación examen final ponderación»." } }),
  },
  async run(args, session) {
    const documents = session.snapshot.documents
    if (documents === null) return toolError("La carrera no tiene documentos de apoyo con texto.")
    const query = typeof args.consulta === "string" ? proposalText(args.consulta) : ""
    if (query === "" || [...query].length > QUERY_CHARACTERS) return toolError(`Escriba en «consulta» de 1 a ${QUERY_CHARACTERS} caracteres.`)
    const definition = session.snapshot.template.definition
    const hits = await documents.search(query)
    return toolOk({
      fragmentos: hits.map((hit) => ({ documento: sendable(hit.title, definition), pagina: hit.page, texto: sendable(hit.text, definition) })),
      ...(hits.length === 0 ? { aviso: "No se encontró nada con esas palabras. Pruebe con otras o con sinónimos." } : {}),
    })
  },
}

function proposalOf(raw: unknown, position: number, session: TeacherToolSession, taken: OfferedProposal[]): OfferedProposal | string {
  const given = record(raw)
  const refuse = (reason: string) => `Propuesta ${position}: ${reason}`
  const read = session.snapshot.fields.filter((readable) => session.delivered.has(readable.field.id))
  const match = read.flatMap((readable) => offeredTargets(readable).map((target) => ({ readable, target }))).find(({ target }) => target.name === given.destino)
  if (match === undefined) return refuse("ese destino no está disponible. Lea el campo con leer_campos y use uno de sus destinos.")
  const { readable, target } = match
  if (taken.some((other) => other.fieldId === readable.field.id && other.target.space === target.space)) return refuse("ese destino ya tiene otra propuesta.")
  const text = typeof given.texto === "string" ? proposalText(given.texto) : ""
  const basis = typeof given.fundamento === "string" ? proposalText(given.fundamento) : ""
  if (text === "" || basis === "") return refuse("escriba el texto y en qué se basa.")
  const outcome = applyToTarget(session.snapshot, readable, target, text)
  if ("problem" in outcome) return refuse(sendable(outcome.problem, session.snapshot.template.definition))
  return {
    fieldId: readable.field.id,
    target: { kind: target.kind, space: target.space, fieldKey: readable.field.key, fieldLabel: target.kind === "entrada" ? `${target.name} de ${readable.label}` : readable.label },
    text,
    basis: strLimit(basis, BASIS_CHARACTERS),
  }
}

const respond: TeacherTool = {
  spec: {
    name: ANSWER,
    description: "Termina el turno con un mensaje para el docente y, si corresponde, sus propuestas.",
    parameters: object({
      mensaje: { type: "string", description: "Respuesta para el docente en hasta tres frases cortas: lo principal o su pregunta; si pidió datos concretos, la lista completa." },
      propuestas: {
        type: "array",
        description: `De 0 a ${MAX_PROPOSALS} propuestas.`,
        items: object({
          destino: { type: "string", description: "Destino tal como lo devolvió leer_campos." },
          texto: { type: "string", description: "Contenido final tal como quedará en el sílabo, en texto plano, sin instrucciones ni consejos." },
          fundamento: { type: "string", description: "Una frase corta con los datos y campos usados." },
        }),
      },
    }),
  },
  run(args, session) {
    const message = typeof args.mensaje === "string" ? proposalText(args.mensaje) : ""
    if (message === "") return toolError("El parámetro «mensaje» no puede quedar vacío.")
    const given = items(args.propuestas)
    if (given === null || given.length > MAX_PROPOSALS) return toolError(`«propuestas» debe ser una lista de hasta ${MAX_PROPOSALS} propuestas.`)
    const accepted: OfferedProposal[] = []
    for (const [index, raw] of given.entries()) {
      const outcome = proposalOf(raw, index + 1, session, accepted)
      if (typeof outcome === "string") return toolError(outcome)
      accepted.push(outcome)
    }
    session.proposals = accepted
    return toolFinish(ANSWER, cut(message, MESSAGE_CHARACTERS))
  },
}

export const TEACHER_TOOLS: readonly TeacherTool[] = [readFields, readCurriculum, searchDocuments, respond]

export async function runTeacherTool(call: AiToolCall, session: TeacherToolSession): Promise<ToolResult> {
  const tool = TEACHER_TOOLS.find((candidate) => candidate.spec.name === call.name)
  if (tool === undefined) return toolError("Esa función no existe.")
  return call.arguments === null ? toolError("Los argumentos no son un objeto JSON válido.") : tool.run(call.arguments, session)
}
