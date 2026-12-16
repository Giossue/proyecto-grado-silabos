import { OPTION_ENTRY_OPTIONS_MAX, OPTION_NAME_MAX, OPTION_TEXT_MAX, type OptionTarget } from "@silabos/shared/lib/optionBank"
import type { PhpRecord } from "../configuration/phpValues"
import { AiContractException, AiGatewayUnavailable, AiProviderError, BUSY, type AiAgentGateway, type AiToolSpec } from "./gateway"

export const PROPOSE_TOOL = "proponer_grupos"
export const MAX_SOURCE_CHARACTERS = 60000
export const MAX_GROUPS = 12
export const REQUEST_MAX = 500

export const NO_GROUPS = "sin_grupos"
export const NO_TEXT = "sin_texto"
export const INVALID_ANSWER = "respuesta_invalida"
export const AI_BUSY = BUSY
export const AI_UNAVAILABLE = "no_disponible"

export const PROPOSAL_MESSAGES: Record<string, string> = {
  [NO_GROUPS]: "La IA no encontró opciones en los documentos. Pruebe con otros o explique qué busca.",
  [NO_TEXT]: "No se pudo leer texto de los documentos elegidos. Si los acaba de subir, espere unos minutos e intente otra vez.",
  [INVALID_ANSWER]: "La IA no devolvió una propuesta válida. Inténtelo otra vez.",
  [AI_BUSY]: "La IA está ocupada. Inténtelo en unos minutos.",
  [AI_UNAVAILABLE]: "La IA no está disponible por ahora. Inténtelo más tarde.",
  vencida: "La propuesta tardó demasiado. Inténtelo otra vez.",
}

export type ProposalSource = { title: string; text: string }
export type ProposedGroup = { name: string; options: string[]; targets: string[] }
export type ProposalPrompt = { career: string; request: string; sources: ProposalSource[]; targets: readonly OptionTarget[]; existing: readonly string[] }

export class ProposalFailure extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

const SYSTEM = [
  "Usted ayuda a la Coordinación de una carrera universitaria a armar su banco de opciones.",
  "Una opción es un texto corto y completo que el docente pega tal cual en un campo de su sílabo y luego puede cambiar.",
  "Lea los documentos y proponga grupos de opciones. Cada grupo tiene un nombre claro, sus opciones y los campos del sílabo donde sirven.",
  "Reglas:",
  "- Use solo lo que dicen los documentos; no invente datos, normas, cifras ni nombres.",
  "- Escriba en español, sin numerar ni poner viñetas en las opciones.",
  "- Entre 3 y 8 grupos; cada uno con entre 3 y 15 opciones de una o dos frases.",
  "- En «campos» ponga solo ids de la lista de campos disponibles donde esas opciones encajan; puede dejarlo vacío si ninguno encaja.",
  "- No repita grupos que ya existen en el banco.",
  "- Si Coordinación indicó qué busca, priorice eso.",
  `Responda solo llamando a la herramienta ${PROPOSE_TOOL}.`,
].join("\n")

export function proposalTool(targets: readonly OptionTarget[]): AiToolSpec {
  const ids = targets.map((target) => target.id)
  return {
    name: PROPOSE_TOOL,
    description: "Entrega los grupos de opciones propuestos para el banco de la carrera.",
    parameters: {
      type: "object",
      properties: {
        grupos: {
          type: "array",
          description: "Grupos de opciones propuestos.",
          items: {
            type: "object",
            properties: {
              nombre: { type: "string", description: "Nombre corto del grupo." },
              opciones: { type: "array", items: { type: "string" }, description: "Textos que el docente pega." },
              campos: { type: "array", items: ids.length > 0 ? { type: "string", enum: ids } : { type: "string" }, description: "Ids de los campos donde aparecen." },
            },
            required: ["nombre", "opciones", "campos"],
            additionalProperties: false,
          },
        },
      },
      required: ["grupos"],
      additionalProperties: false,
    },
  }
}

export function sourceText(sources: readonly ProposalSource[]): string {
  const readable = sources.filter((source) => source.text.trim() !== "")
  if (readable.length === 0) return ""
  const share = Math.floor(MAX_SOURCE_CHARACTERS / readable.length)
  return readable.map((source) => `### ${source.title}\n${[...source.text.trim()].slice(0, share).join("")}`).join("\n\n")
}

export function proposalMessage({ career, request, sources, targets, existing }: ProposalPrompt): string {
  const fields = targets.map((target) => `- ${target.id}: ${target.label} (${target.group})`).join("\n")
  return [
    `Carrera: ${career}`,
    `Qué busca Coordinación: ${request.trim() === "" ? "lo que sirva a los docentes según los documentos" : request.trim()}`,
    `Campos disponibles (id: nombre (sección)):\n${fields === "" ? "- ninguno" : fields}`,
    `Grupos que ya existen en el banco: ${existing.length === 0 ? "ninguno" : existing.join("; ")}`,
    `Documentos:\n${sourceText(sources)}`,
  ].join("\n\n")
}

const textOf = (value: unknown, limit: number): string => (typeof value === "string" ? [...value.replace(/\s+/gu, " ").trim()].slice(0, limit).join("").trim() : "")
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export function cleanGroups(raw: unknown, targets: readonly OptionTarget[]): ProposedGroup[] {
  const known = new Set(targets.map((target) => target.id))
  const seen = new Set<string>()
  const groups: ProposedGroup[] = []
  for (const item of listOf(raw)) {
    const group = typeof item === "object" && item !== null ? (item as PhpRecord) : {}
    const name = textOf(group.nombre, OPTION_NAME_MAX)
    const options = [...new Set(listOf(group.opciones).map((option) => textOf(option, OPTION_TEXT_MAX).replace(/^([-•*]|\d+[.)])\s+/u, "")).filter((option) => option !== ""))].slice(0, OPTION_ENTRY_OPTIONS_MAX)
    const fields = [...new Set(listOf(group.campos).filter((target): target is string => typeof target === "string" && known.has(target)))]
    const key = name.toLocaleLowerCase("es")
    if (name === "" || options.length === 0 || seen.has(key)) continue
    seen.add(key)
    groups.push({ name, options, targets: targets.filter((target) => fields.includes(target.id)).map((target) => target.id) })
    if (groups.length >= MAX_GROUPS) break
  }
  return groups
}

export async function proposeGroups(gateway: AiAgentGateway, prompt: ProposalPrompt, userTag: string): Promise<ProposedGroup[]> {
  if (sourceText(prompt.sources) === "") throw new ProposalFailure(NO_TEXT)
  let step
  try {
    step = await gateway.step({ system: SYSTEM, messages: [{ role: "user", content: proposalMessage(prompt) }], tools: [proposalTool(prompt.targets)], userTag })
  } catch (error) {
    if (error instanceof AiProviderError) throw new ProposalFailure(error.reason === BUSY ? AI_BUSY : AI_UNAVAILABLE)
    if (error instanceof AiGatewayUnavailable) throw new ProposalFailure(AI_UNAVAILABLE)
    if (error instanceof AiContractException) throw new ProposalFailure(INVALID_ANSWER)
    throw error
  }
  const call = step.toolCalls.find((item) => item.name === PROPOSE_TOOL)
  if (call === undefined || call.arguments === null) throw new ProposalFailure(INVALID_ANSWER)
  const groups = cleanGroups(call.arguments.grupos, prompt.targets)
  if (groups.length === 0) throw new ProposalFailure(NO_GROUPS)
  return groups
}
