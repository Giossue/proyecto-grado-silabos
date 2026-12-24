import type { AssistantAnswerUsage, AssistantChatMessage } from "@/api/assistantUsage"
import { AnswerSteps } from "@/components/domain/ai/AnswerSteps"
import { AnswerText } from "@/components/domain/ai/AnswerText"
import { ChatBubble } from "@/components/domain/ai/ChatBubble"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { counted, formatCount } from "@/lib/numberDisplay"
import { withoutFinalPeriod } from "@/lib/utils"
import { formatSpent } from "../gasto/spendingDisplay"

const joined = (parts: (string | null)[]): string => parts.filter((part) => part !== null && part !== "").join(" · ")

function AnswerUsage({ usage }: { usage: AssistantAnswerUsage }) {
  const { model, seconds, chat, documents, internet, cost_usd } = usage
  return (
    <div className="flex flex-col gap-0.5 border-t pt-2 text-xs text-muted-foreground" data-answer-usage="">
      <p className="font-medium">{joined([model, seconds === null ? null : `${formatCount(seconds)} s`, cost_usd === null ? "—" : formatSpent(cost_usd)])}</p>
      <p>
        Chat: {formatCount(chat.input + chat.output)} tokens{chat.cached > 0 ? `, ${formatCount(chat.cached)} de ellos en caché` : ""}
      </p>
      {documents ? (
        <p>
          Documentos: {formatCount(documents.input + documents.output)} tokens en {counted(documents.times, "lectura", "lecturas")}
        </p>
      ) : null}
      {internet ? <p>Internet: {counted(internet.times, "consulta", "consultas")}</p> : null}
    </div>
  )
}

export function UsageMessage({ message, teacher }: { message: AssistantChatMessage; teacher: string }) {
  const asked = message.role === "usuario"
  const working = message.status === "pendiente" || message.status === "en_ejecucion"
  return (
    <ChatBubble asked={asked} label={`${asked ? teacher : "Asistente IA"} · ${formatDateDisplay(message.created_at)}`}>
      {asked ? null : <AnswerSteps steps={message.steps ?? []} since={working ? message.created_at : null} />}
      {message.content ? asked ? <p className="break-words whitespace-pre-wrap">{message.content}</p> : <AnswerText text={message.content} /> : null}
      {message.sources.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {message.sources.map((source) => (
            <li key={source.n} className="break-words">
              [{source.n}] {source.title || source.site} · {source.site}
            </li>
          ))}
        </ul>
      ) : null}
      {message.status === "fallido" ? (
        <Alert variant="destructive">
          <AlertDescription>{withoutFinalPeriod(message.error ?? "No se pudo completar el pedido")}</AlertDescription>
        </Alert>
      ) : null}
      {message.usage ? <AnswerUsage usage={message.usage} /> : null}
    </ChatBubble>
  )
}
