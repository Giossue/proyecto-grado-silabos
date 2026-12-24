"use client"

import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { chatStateNote } from "@silabos/shared/lib/assistantChatState"
import type { AssistantConversationChat, AssistantThread } from "@/api/assistantUsage"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useMissingPage } from "@/composables/useMissingPage"
import { PHONE, useMediaQuery } from "@/hooks/useMediaQuery"
import { counted } from "@/lib/numberDisplay"
import { missingRecord, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { mergeUrlParams } from "@/lib/urlFilters"
import { cn } from "@/lib/utils"
import { assistantConversationQuery, assistantTeacherQuery } from "@/queries/assistantUsage"
import { ChatStateBadge } from "../../../ChatStateBadge"
import { formatSpent } from "../../../gasto/spendingDisplay"
import { shortDate } from "../../cells"
import { threadKey } from "../../usageRows"
import { UsageMessage } from "../../UsageMessage"

const totalOf = (threads: AssistantThread[]): string => {
  const questions = threads.reduce((sum, thread) => sum + thread.questions, 0)
  const usd = threads.reduce((sum, thread) => sum + (thread.cost_usd ?? 0), 0)
  return `${counted(questions, "pregunta", "preguntas")} en ${counted(threads.length, "materia", "materias")} · ${formatSpent(usd)}`
}

type SubjectListProps = { threads: AssistantThread[]; chosen: string; onChoose: (key: string) => void }

function SubjectList({ threads, chosen, onChoose }: SubjectListProps) {
  const phone = useMediaQuery(PHONE)
  const several = { career: new Set(threads.map(({ career }) => career)).size > 1, period: new Set(threads.map(({ period }) => period)).size > 1 }
  const placeOf = (thread: AssistantThread): string => [`Paralelo ${thread.parallel}`, several.career ? thread.career : null, several.period ? thread.period : null].filter(Boolean).join(" · ")

  if (phone)
    return (
      <Select value={chosen} onValueChange={onChoose}>
        <SelectTrigger aria-label="Materia" className="w-full bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {threads.map((thread) => (
              <SelectItem key={threadKey(thread)} value={threadKey(thread)}>
                {thread.subject} · {placeOf(thread)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    )

  return (
    <Card className="gap-0 self-start py-2 lg:sticky lg:top-4" data-tour="assistant-subjects">
      <h2 className="px-4 py-2 font-heading font-medium">Materias</h2>
      <ul className="flex flex-col">
        {threads.map((thread) => {
          const key = threadKey(thread)
          return (
            <li key={key}>
              <button
                type="button"
                aria-current={key === chosen ? "true" : undefined}
                onClick={() => onChoose(key)}
                className={cn("focus-ring-inset flex w-full cursor-pointer flex-col gap-0.5 border-l-3 border-transparent px-4 py-2.5 text-left outline-hidden transition-interactive hover:bg-accent", key === chosen && "border-primary bg-accent")}
              >
                <span className={cn(key === chosen && "font-medium")}>{thread.subject}</span>
                <span className="text-sm text-muted-foreground">{placeOf(thread)}</span>
                <span className="text-sm text-muted-foreground">
                  {counted(thread.questions, "pregunta", "preguntas")} · {shortDate(thread.last_at)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

const Divider = ({ children }: { children: string }) => (
  <p className="flex items-center gap-3 text-center text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border" data-chat-divider="">
    {children}
  </p>
)

const GONE = new Set<AssistantConversationChat["state"]>(["silabo_reiniciado", "silabo_eliminado"])

function Conversation({ teacher, thread }: { teacher: { id: string; name: string }; thread: AssistantThread }) {
  const query = useQuery(assistantConversationQuery(teacher.id, thread.parallel_id, thread.period_id))
  const chats = query.data?.chats ?? null
  const error = queryErrorMessage(query, "No se pudo cargar la conversación")
  const last = chats?.at(-1)

  return (
    <Card data-tour="assistant-conversation">
      <CardHeader className="border-b">
        <CardTitle>{thread.subject}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Paralelo {thread.parallel} · {thread.career} · {thread.period}
        </p>
        {last ? (
          <CardAction>
            <ChatStateBadge chat={last} />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
        {!chats && !error ? <LoadingSkeleton variant="notifications" rows={3} /> : null}
        {chats?.map((chat, index) => (
          <section key={chat.id} className="flex flex-col gap-5">
            <Divider>{index === 0 ? shortDate(chat.started_at) : `Chat nuevo · ${shortDate(chat.started_at)}`}</Divider>
            {chat.messages.map((message) => (
              <UsageMessage key={message.id} message={message} teacher={teacher.name} />
            ))}
            {GONE.has(chat.state) ? <Divider>{`${chatStateNote(chat.state, chat.state_reason)}${chat.state_at === null ? "" : ` · ${shortDate(chat.state_at)}`}`}</Divider> : null}
          </section>
        ))}
      </CardContent>
    </Card>
  )
}

export default function AssistantTeacherPage() {
  const id = String(useParams<{ teacher?: string }>()?.teacher ?? "")
  const params = useSearchParams()
  const [asked, setAsked] = useState(() => params.get("materia") ?? "")
  const career = params.get("carrera") ?? ""
  const query = useQuery(assistantTeacherQuery(id))
  useMissingPage(missingRecord(query))
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar lo que preguntó el docente")
  const thread = data?.threads.find((each) => threadKey(each) === asked) ?? data?.threads.find((each) => career !== "" && each.career_code?.toLowerCase() === career.toLowerCase()) ?? data?.threads[0]

  const choose = (key: string): void => {
    setAsked(key)
    mergeUrlParams({ materia: key })
  }

  return (
    <PageFrame
      title={data?.teacher.name ?? "Docente"}
      size="wide"
      loading={!data && !error}
      eyebrow={
        <Button asChild variant="link" className="h-auto px-0">
          <Link href={career === "" ? paths.admin.assistantUsage : paths.admin.assistantCareerTeachers(career)}>
            <ArrowLeft aria-hidden="true" />
            {career === "" ? "Volver a las carreras" : "Volver a la carrera"}
          </Link>
        </Button>
      }
      description={data ? totalOf(data.threads) : ""}
    >
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton variant="notifications" /> : null}
      {data && !error ? (
        thread ? (
          <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <SubjectList threads={data.threads} chosen={threadKey(thread)} onChoose={choose} />
            <Conversation key={threadKey(thread)} teacher={data.teacher} thread={thread} />
          </div>
        ) : (
          <Card>
            <CardContent className="text-center text-muted-foreground">No ha usado el asistente</CardContent>
          </Card>
        )
      ) : null}
    </PageFrame>
  )
}
