import type { AiConfig } from "./config"
import { GEMINI_ENDPOINT, geminiHeaders, geminiUsage } from "./geminiGateway"
import { DocumentReaderCut, envelopeOf, heading, items, JSON_HEADERS, OUTPUT_TOKENS, textOf, type ReadRequest, type Send, type Spent } from "./reading"

const GEMINI_READING = "low"

export async function readWithGemini(config: AiConfig, request: ReadRequest, send: Send, spent: Spent): Promise<string> {
  const response = await send(GEMINI_ENDPOINT, {
    headers: { ...JSON_HEADERS, ...geminiHeaders(config) },
    body: JSON.stringify({
      model: config.model,
      store: false,
      system_instruction: request.instructions,
      input: [
        ...request.documents.flatMap((document) => [
          { type: "text", text: heading(document) },
          { type: "document", data: document.pdf.toString("base64"), mime_type: "application/pdf" },
        ]),
        { type: "text", text: request.question },
      ],
      generation_config: { max_output_tokens: request.output ?? OUTPUT_TOKENS, thinking_level: GEMINI_READING },
    }),
  })
  const envelope = await envelopeOf(response)
  spent(config.model, geminiUsage(envelope))
  if (envelope.status === "incomplete") throw new DocumentReaderCut()
  if (envelope.status !== "completed") return ""
  return items(envelope.steps)
    .filter((step) => step.type === "model_output")
    .flatMap((step) => items(step.content))
    .filter((part) => part.type === "text")
    .map((part) => textOf(part.text))
    .join("")
}
