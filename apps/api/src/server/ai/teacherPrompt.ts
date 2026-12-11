import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PARTS, type AssistantInstructions } from "@silabos/shared/lib/assistantInstructions"

export function teacherSystemPrompt(instructions: AssistantInstructions = DEFAULT_INSTRUCTIONS): string {
  return INSTRUCTION_PARTS.map(({ clave }) => instructions[clave].trim()).filter((part) => part !== "").join("\n\n")
}
