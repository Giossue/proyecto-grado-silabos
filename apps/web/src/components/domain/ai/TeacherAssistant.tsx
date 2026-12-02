"use client"

import { Bot, Lightbulb, MessageSquarePlus, RotateCcw, Send, X } from "lucide-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { sendTeacherAssistantMessage, startNewTeacherAssistantChat, type TeacherAssistantChat, type TeacherAssistantMessage } from "@/api/teacherAssistant"
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation"
import { Message, MessageContent } from "@/components/ai-elements/message"
import { RobotAvatar } from "@/components/domain/ai/avatar/RobotAvatar"
import { useAvatarController } from "@/components/domain/ai/avatar/useAvatarController"
import { renderChatMarkdown } from "@/components/domain/ai/chatMarkdown"
import { TeacherProposalCard } from "@/components/domain/ai/TeacherProposalCard"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { useScrollDirection } from "@/composables/useScrollDirection"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import { assistantFailure, teacherAssistantKeys } from "@/queries/teacherAssistant"
import { TEACHER_ASSISTANT_MESSAGE_MAX, teacherAssistantRequestSchema } from "@silabos/shared/schemas/syllabus"


const SUGGESTIONS = [
  "Mejore la redacción de lo que ya escribí",
  "¿Qué me recomienda en los campos vacíos?",
  "Compare mis textos con las horas y semanas",
]

const PANEL_ID = "teacher-assistant-panel"
const UNAVAILABLE = "El asistente no está disponible por ahora. Puede seguir editando su sílabo"
const SEND_FAILURE = { fallback: "No se pudo enviar el pedido. Revise su conexión e inténtelo de nuevo", missing: "No encontramos este sílabo. Recargue la página" }
const NEW_CHAT_FAILURE = { fallback: "No se pudo iniciar un nuevo chat. Revise su conexión e inténtelo de nuevo", missing: SEND_FAILURE.missing }

const messageSchema = teacherAssistantRequestSchema().pick({ message: true })

const forbidden = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 403

const questionBefore = (messages: TeacherAssistantMessage[], index: number): string | null =>
  messages.slice(0, index).findLast((item) => item.role === "usuario")?.content ?? null

type Request = { text: string; typed: boolean }

type TeacherAssistantProps = {
  syllabusId: string
  chat: TeacherAssistantChat | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onBeforeSend: () => Promise<unknown>
  onForbidden: () => void
}

export function TeacherAssistant({ syllabusId, chat, open, onOpenChange, onBeforeSend, onForbidden }: TeacherAssistantProps) {
  const queryClient = useQueryClient()
  const form = useSchemaForm(messageSchema, { defaultValues: { message: "" } })
  const messageField = form.register("message")
  const messageErrors = errorMessages(form.formState.errors.message)
  const [sendProblem, setSendProblem] = useState<string | null>(null)
  const [engaged, setEngaged] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  const panel = useRef<HTMLElement>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const { hidden } = useScrollDirection()

  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setSendProblem(null)
  }

  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  const refresh = (): Promise<void> => queryClient.invalidateQueries({ queryKey: teacherAssistantKeys.chat(syllabusId) })
  const sending = useMutation({
    mutationFn: async ({ text }: Request) => {
      await onBeforeSend()
      return sendTeacherAssistantMessage(syllabusId, text, crypto.randomUUID())
    },
    onMutate: () => setSendProblem(null),
    onSuccess: async (_result, { text, typed }) => {
      if (typed && String(form.getValues("message") ?? "").trim() === text) form.reset({ message: "" })
      await refresh()
    },
    onError: async (reason, { typed }) => {
      if (forbidden(reason)) {
        onForbidden()
        return
      }
      const invalid = reason instanceof ApiError && reason.status === 422 ? reason.errors.message?.[0] : undefined
      if (invalid && typed) form.setError("message", { type: "server", message: invalid }, { shouldFocus: true })
      else setSendProblem(assistantFailure(reason, SEND_FAILURE))
      await refresh()
    },
  })

  const restarting = useMutation({
    mutationFn: () => startNewTeacherAssistantChat(syllabusId),
    onMutate: () => setSendProblem(null),
    onSuccess: refresh,
    onError: async (reason) => {
      if (forbidden(reason)) {
        onForbidden()
        return
      }
      setSendProblem(assistantFailure(reason, NEW_CHAT_FAILURE))
      await refresh()
    },
  })

  const available = chat?.available === true ? chat : null
  const messages = available?.messages ?? []
  const busy = available?.busy === true
  const waitingAnswer = sending.isPending || busy
  const received = messages.filter((item) => item.role === "asistente" && item.status === "completado").length
  const avatar = useAvatarController({ userEngaged: engaged, awaitingModel: waitingAnswer, receivedCount: received })
  const canRestart = available !== null && messages.length > 0 && !waitingAnswer && !restarting.isPending

  const send = form.handleSubmit(({ message }) => {
    if (!waitingAnswer) sending.mutate({ text: String(message).trim(), typed: true })
  })

  const close = (): void => {
    onOpenChange(false)
    toggleButton.current?.focus()
  }

  const suggest = (suggestion: string): void => {
    form.setValue("message", suggestion)
    form.setFocus("message")
  }

  return (
    <>
      {open ? (
        <aside
          ref={panel}
          id={PANEL_ID}
          tabIndex={-1}
          aria-label="Asistente IA"
          data-assistant-panel=""
          className="fixed right-6 bottom-24 scroll-lock-offset z-40 h-[min(var(--layout-assistant-height),calc(100dvh-7rem))] w-(--layout-syllabus-aside-width) max-w-[calc(100vw-2rem)] outline-hidden max-sm:inset-x-4 max-sm:top-20 max-sm:right-4 max-sm:bottom-[calc(var(--page-mobile-actions-bottom)+4.25rem)] max-sm:h-auto max-sm:w-auto"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) close()
          }}
        >
          <Card className="assistant-panel gap-0 overflow-hidden py-0 shadow-menu">
            <CardHeader className="flex shrink-0 flex-row items-center gap-3 border-b px-4 py-3">
              <RobotAvatar {...avatar.state} className="h-9 w-11 shrink-0" />
              <CardTitle className="min-w-0 flex-1">Asistente IA</CardTitle>
              {available ? (
                <Button type="button" variant="outline" size="sm" disabled={!canRestart} onClick={() => restarting.mutate()}>
                  {restarting.isPending ? <Spinner data-icon="inline-start" /> : <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />}
                  Nuevo chat
                </Button>
              ) : null}
            </CardHeader>
            <Conversation aria-label="Conversación con el asistente" className="min-h-24 flex-1">
              <ConversationContent scrollClassName="[scrollbar-gutter:auto]!" className="gap-5 px-4 py-4">
                {available && !messages.length ? (
                  <Empty className="justify-start gap-3 p-0 md:p-0">
                    <EmptyHeader className="max-w-full">
                      <EmptyTitle>¿Con qué le ayudo?</EmptyTitle>
                    </EmptyHeader>
                    <EmptyContent className="max-w-full gap-2" data-suggestions>
                      {SUGGESTIONS.map((suggestion) => (
                        <Button key={suggestion} type="button" variant="outline" className="h-auto w-full justify-start py-2 text-left whitespace-normal" onClick={() => suggest(suggestion)}>
                          <Lightbulb data-icon="inline-start" aria-hidden="true" />
                          {suggestion}
                        </Button>
                      ))}
                    </EmptyContent>
                  </Empty>
                ) : null}
                {messages.map((item, index) => {
                  const retry = index === messages.length - 1 && item.role === "asistente" && item.status === "fallido" ? questionBefore(messages, index) : null
                  return (
                    <Message key={item.id} from={item.role === "usuario" ? "user" : "assistant"} className={item.role === "usuario" ? "max-w-[85%] min-w-0" : "max-w-full min-w-0"}>
                      <MessageContent className={item.role === "usuario" ? "max-w-full min-w-0" : "w-full max-w-full min-w-0"}>
                        <p className="text-xs font-medium text-muted-foreground">{item.role === "usuario" ? "Usted" : "Asistente"}</p>
                        {item.content && item.role === "asistente" ? (
                          <div className="flex flex-col gap-2 break-words">{renderChatMarkdown(item.content)}</div>
                        ) : item.content ? (
                          <p className="break-words whitespace-pre-wrap">{item.content}</p>
                        ) : null}
                        {item.status === "pendiente" || item.status === "en_ejecucion" ? (
                          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Spinner />
                            Preparando la respuesta…
                          </p>
                        ) : null}
                        {item.status === "fallido" ? (
                          <Alert variant="destructive">
                            <AlertDescription>{withoutFinalPeriod(item.error ?? "No se pudo completar el pedido")}</AlertDescription>
                          </Alert>
                        ) : null}
                        {retry && !busy && available ? (
                          <Button type="button" variant="outline" size="sm" className="w-fit" disabled={sending.isPending} onClick={() => sending.mutate({ text: retry, typed: false })}>
                            {sending.isPending ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" aria-hidden="true" />}
                            Intentar de nuevo
                          </Button>
                        ) : null}
                        {item.proposals.map((proposal) => (
                          <TeacherProposalCard key={proposal.id} proposal={proposal} />
                        ))}
                      </MessageContent>
                    </Message>
                  )
                })}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
            <CardContent className="flex shrink-0 flex-col gap-3 border-t px-4 py-3">
              {!available ? (
                <Alert>
                  <AlertDescription>{UNAVAILABLE}</AlertDescription>
                </Alert>
              ) : (
                <form onSubmit={(event) => void send(event)} noValidate className="flex flex-col gap-3">
                  {sendProblem ? (
                    <Alert variant="destructive">
                      <AlertDescription>{sendProblem}</AlertDescription>
                    </Alert>
                  ) : null}
                  <Field data-invalid={Boolean(messageErrors)}>
                    <FieldLabel htmlFor="teacher-assistant-message" className="sr-only">Su pedido al asistente</FieldLabel>
                    <Textarea
                      id="teacher-assistant-message"
                      {...messageField}
                      rows={2}
                      maxLength={TEACHER_ASSISTANT_MESSAGE_MAX}
                      className="max-h-32 resize-none"
                      placeholder="Escriba lo que necesita"
                      aria-invalid={Boolean(messageErrors)}
                      onFocus={() => setEngaged(true)}
                      onBlur={(event) => {
                        setEngaged(false)
                        void messageField.onBlur(event)
                      }}
                    />
                    <FieldError errors={messageErrors} />
                  </Field>
                  <Button type="submit" className="ml-auto" disabled={waitingAnswer}>
                    {waitingAnswer ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden="true" />}
                    Enviar
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </aside>
      ) : null}
      <Button
        ref={toggleButton}
        type="button"
        data-tour="teacher-assistant"
        data-floating-anchor=""
        className={cn(
          "fixed right-6 bottom-6 scroll-lock-offset z-40 h-12 rounded-full px-5 shadow-menu transition-[color,background-color,box-shadow,translate,opacity]",
          "max-sm:right-[calc(var(--page-mobile-actions-right)+4.25rem)] max-sm:bottom-[calc(var(--page-mobile-actions-bottom)+0.25rem)]",
          !open && hidden && "max-sm:pointer-events-none max-sm:translate-y-24 max-sm:opacity-0",
        )}
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        onClick={() => onOpenChange(!open)}
      >
        {open ? <X data-icon="inline-start" aria-hidden="true" /> : waitingAnswer ? <Spinner data-icon="inline-start" /> : <Bot data-icon="inline-start" aria-hidden="true" />}
        {open ? "Cerrar asistente" : "Asistente"}
      </Button>
    </>
  )
}
