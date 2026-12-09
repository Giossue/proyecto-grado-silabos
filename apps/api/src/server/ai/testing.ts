import { phpShape, type PhpRecord } from "../configuration/phpValues"
import { contentForField, fieldDocument } from "../configuration/templateDraft"
import type { SyllabusTemplate, TemplateSection } from "../configuration/templatePresentation"
import { officialDefinition, officialSections } from "../configuration/templateProvisioner"
import { normalizeFieldDocument } from "../configuration/templateRuntime"
import { aiConfig, type AiConfig } from "./config"
import type { AiAgentGateway, AiAgentRequest, AiAgentStep } from "./gateway"
import { phpJson } from "./php"

export const TEMPLATE_ID = "01a1c5ba-10b4-7129-925f-c28a9489323c"

export function officialTemplate(): SyllabusTemplate {
  const definition = officialDefinition()
  let counter = 0
  const id = (prefix: string) => `01a1c5ba-${prefix}-7000-8000-${String(++counter).padStart(12, "0")}`
  const sections: TemplateSection[] = officialSections().map((section, sectionIndex) => ({
    id: id("2222"),
    key: section.key,
    title: section.title,
    orientation: section.orientation,
    position: sectionIndex + 1,
    blocks: section.fields.map((field, fieldIndex) => {
      const blockId = id("1111")
      const content = phpShape(contentForField(field.responsible, normalizeFieldDocument(fieldDocument(field.content), definition))) as PhpRecord
      return {
        id: blockId,
        key: field.key,
        title: field.label ?? "",
        position: fieldIndex + 1,
        fields: [{ id: id("0000"), blockId, key: field.key, label: field.label ?? "", responsible: field.responsible, content }],
      }
    }),
  }))
  // These tests exercise the Coordination career-project rules, so they keep the earlier official split,
  // when Coordination filled points 2, 3, 4, 5 and 7 (the official template now gives every field to the teacher).
  const legacy = { ...structuredClone(definition), teacher_fields: LEGACY_TEACHER_FIELDS }
  return { id: TEMPLATE_ID, modifiedAt: null, definition: legacy, sections }
}

export const LEGACY_TEACHER_FIELDS = ["asignatura", "nombre_campus", "correquisitos_asignatura", "formacion_docente", "unidades", "contribucion_perfil", "conducta_etica", "bibliografia", "bibliografia_complementaria"]

export function testConfig(overrides: Partial<AiConfig> = {}): AiConfig {
  return { ...aiConfig({ AI_DRIVER: "baseline" }), ...overrides }
}

export type ScriptedGateway = AiAgentGateway & { requests: AiAgentRequest[]; toolResults(index: number): string[] }

let sequence = 0

export function resetCallSequence(): void {
  sequence = 0
}

export function calls(...items: [string, PhpRecord?][]): AiAgentStep {
  return {
    gatewayVersion: "guion",
    content: null,
    toolCalls: items.map(([name, args = {}]) => ({
      id: `call-${++sequence}`,
      name,
      arguments: args,
      rawArguments: Object.keys(args).length === 0 ? "{}" : phpJson(args, { unicode: true }),
    })),
    usage: { prompt: 100, completion: 10, cached: 80 },
  }
}

export function call(name: string, args: PhpRecord = {}): AiAgentStep {
  return calls([name, args])
}

export function scriptedGateway(script: (AiAgentStep | Error)[]): ScriptedGateway {
  const requests: AiAgentRequest[] = []
  let index = 0
  return {
    requests,
    version: () => "guion",
    step: async (request) => {
      requests.push(request)
      const next = script[index++]
      if (next === undefined) throw new Error("El guion de la prueba se agotó.")
      if (next instanceof Error) throw next
      return next
    },
    toolResults: (position) => requests[position].messages.filter((message) => message.role === "tool").map((message) => message.content ?? ""),
  }
}

