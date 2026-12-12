import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PARTS, type AssistantInstructions } from "@silabos/shared/lib/assistantInstructions"

export function teacherSystemPrompt(instructions: AssistantInstructions = DEFAULT_INSTRUCTIONS): string {
  return INSTRUCTION_PARTS.flatMap(({ clave, etiqueta }) => {
    const text = instructions[clave].trim()
    return text === "" ? [] : [`<${etiqueta}>\n${text}\n</${etiqueta}>`]
  }).join("\n\n")
}
