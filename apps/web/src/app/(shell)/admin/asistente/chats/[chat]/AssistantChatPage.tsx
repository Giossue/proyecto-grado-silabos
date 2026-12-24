"use client"

import { ArrowLeft } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import type { AssistantAnswerUsage, AssistantChatMessage } from "@/api/assistantUsage"
import { AnswerSteps } from "@/components/domain/ai/AnswerSteps"
import { AnswerText } from "@/components/domain/ai/AnswerText"
import { ChatBubble } from "@/components/domain/ai/ChatBubble"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useMissingPage } from "@/composables/useMissingPage"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { goBack } from "@/lib/goBack"
import { counted, formatCount, formatDollars } from "@/lib/numberDisplay"
import { missingRecord, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { withoutFinalPeriod } from "@/lib/utils"
import { assistantChatQuery } from "@/queries/assistantUsage"
import { ChatStateLine } from "../../ChatStateBadge"

const joined = (parts: (string | null)[]): string => parts.filter((part) => part !== null && part !== "").join(" · ")

function AnswerUsage({ usage }: { usage: AssistantAnswerUsage }) {
  const { model, seconds, chat, documents, internet, cost_usd } = usage
  return (
    <div className="flex flex-col gap-0.5 border-t pt-2 text-xs text-muted-foreground" data-answer-usage="">
      <p className="font-medium">{joined([model, seconds === null ? null : `${formatCount(seconds)} s`, formatDollars(cost_usd)])}</p>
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

function ChatMessage({ message, teacher }: { message: AssistantChatMessage; teacher: string }) {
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

export default function AssistantChatPage() {
  const router = useRouter()
  const { chat: id } = useParams<{ chat: string }>()
  const query = useQuery(assistantChatQuery(id))
  useMissingPage(missingRecord(query))
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el chat")

  return (
    <PageFrame
      title={data?.chat.subject ?? "Chat"}
      size="narrow"
      loading={!data && !error}
      eyebrow={
        <Button type="button" variant="link" className="h-auto px-0" onClick={() => goBack(router, paths.admin.assistantChats)}>
          <ArrowLeft aria-hidden="true" />
          Volver a los chats
        </Button>
      }
      description={
        data
          ? [
              <ChatStateLine key="state" chat={data.chat} />,
              joined([data.chat.teacher, `Paralelo ${data.chat.parallel}`, data.chat.career, data.chat.period]),
              joined([counted(data.chat.questions, "pregunta", "preguntas"), data.chat.cost_usd === null ? null : formatDollars(data.chat.cost_usd)]),
            ]
          : ["", "", ""]
      }
    >
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton variant="notifications" /> : null}
      {data ? (
        <Card data-tour="assistant-chat">
          <CardContent className="flex flex-col gap-5">
            {data.messages.map((message) => (
              <ChatMessage key={message.id} message={message} teacher={data.chat.teacher} />
            ))}
          </CardContent>
        </Card>
      ) : null}
    </PageFrame>
  )
}
