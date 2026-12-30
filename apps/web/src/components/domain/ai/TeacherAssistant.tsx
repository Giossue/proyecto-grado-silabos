"use client"

import { Globe, Lightbulb, MessageSquarePlus, RotateCcw, Send } from "lucide-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react"
import { ApiError } from "@/api/client"
import { sendTeacherAssistantMessage, startNewTeacherAssistantChat, type TeacherAssistantChat, type TeacherAssistantMessage } from "@/api/teacherAssistant"
import { AnswerSteps } from "@/components/domain/ai/AnswerSteps"
import { AnswerText } from "@/components/domain/ai/AnswerText"
import { AssistantWindow } from "@/components/domain/ai/AssistantWindow"
import { RobotAvatar } from "@/components/domain/ai/avatar/RobotAvatar"
import { useAvatarController } from "@/components/domain/ai/avatar/useAvatarController"
import { ChatBubble } from "@/components/domain/ai/ChatBubble"
import { TEACHER_ASSISTANT_PANEL } from "@/components/domain/ai/TeacherAssistantButton"
import { pagesLabel, SourceCitation, TeacherSources } from "@/components/domain/ai/TeacherSources"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group"
import { MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/message-scroller"
import { Spinner } from "@/components/ui/spinner"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { withoutFinalPeriod } from "@/lib/utils"
import { assistantFailure, teacherAssistantKeys } from "@/queries/teacherAssistant"
import { TEACHER_ASSISTANT_MESSAGE_MAX, teacherAssistantRequestSchema } from "@silabos/shared/schemas/syllabus"


const IMPROVE = "Mejora la redacción de lo que ya escribí"
const COMPARE = "Revisa si mis textos concuerdan entre sí"
const SUGGESTIONS = [IMPROVE, "¿Qué me recomiendas en los campos vacíos?", COMPARE]
const RETURNED_SUGGESTIONS = ["¿Qué me pidieron corregir?", IMPROVE, COMPARE]

const UNAVAILABLE = "No estoy disponible por ahora. Puedes seguir editando tu sílabo"
const SEND_FAILURE = { fallback: "No se pudo enviar el pedido. Revisa tu conexión e inténtalo de nuevo", missing: "No encuentro este sílabo. Recarga la página" }
const UNSAVED_FAILURE = "No se pudo guardar tu último cambio, así que leería una versión anterior. Revisa tu conexión e inténtalo de nuevo"
const NEW_CHAT_FAILURE = { fallback: "No se pudo iniciar un nuevo chat. Revisa tu conexión e inténtalo de nuevo", missing: SEND_FAILURE.missing }

const messageSchema = teacherAssistantRequestSchema().pick({ message: true })

const touchScreen = (): boolean => window.matchMedia("(pointer: coarse)").matches

class UnsavedChanges extends Error {}

const forbidden = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 403

const questionBefore = (messages: TeacherAssistantMessage[], index: number): string | null =>
  messages.slice(0, index).findLast((item) => item.role === "usuario")?.content ?? null

type Request = { text: string; typed: boolean }

type TeacherAssistantProps = {
  syllabusId: string
  chat: TeacherAssistantChat | null
  returned: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Saves what is pending; `false` means it could not, and the request is not sent. */
  onBeforeSend: () => Promise<boolean | void>
  onForbidden: () => void
  /** The header button that opens the window; focus goes back to it on close. */
  opener: RefObject<HTMLButtonElement | null>
}

export function TeacherAssistant({ syllabusId, chat, returned, open, onOpenChange, onBeforeSend, onForbidden, opener }: TeacherAssistantProps) {
  const queryClient = useQueryClient()
  const form = useSchemaForm(messageSchema, { defaultValues: { message: "" } })
  const messageField = form.register("message")
  const messageErrors = errorMessages(form.formState.errors.message)
  const [sendProblem, setSendProblem] = useState<string | null>(null)
  const [engaged, setEngaged] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  const [viewing, setViewing] = useState<string | null>(null)
  const panel = useRef<HTMLElement>(null)
  const sourcesHeading = useRef<HTMLHeadingElement>(null)
  const returnTo = useRef<string | null>(null)

  if (wasOpen !== open) {
    setWasOpen(open)
    setViewing(null)
    if (open) setSendProblem(null)
  }

  const refresh = (): Promise<void> => queryClient.invalidateQueries({ queryKey: teacherAssistantKeys.chat(syllabusId) })
  const sending = useMutation({
    mutationKey: teacherAssistantKeys.send(syllabusId),
    networkMode: "always",
    mutationFn: async ({ text }: Request) => {
      if ((await onBeforeSend()) === false) throw new UnsavedChanges()
      return sendTeacherAssistantMessage(syllabusId, text, crypto.randomUUID())
    },
    onMutate: () => setSendProblem(null),
    onSuccess: async (_result, { text, typed }) => {
      if (typed && String(form.getValues("message") ?? "").trim() === text) form.reset({ message: "" })
      await refresh()
    },
    onError: async (reason, { typed }) => {
      if (reason instanceof UnsavedChanges) {
        setSendProblem(UNSAVED_FAILURE)
        return
      }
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
    networkMode: "always",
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
  // Each finished answer and each step of the one being prepared make the avatar «speak» for a moment.
  const received =
    messages.filter((item) => item.role === "asistente" && item.status === "completado").length +
    messages.reduce((steps, item) => steps + (item.status === "en_ejecucion" ? (item.steps?.length ?? 0) : 0), 0)
  const avatar = useAvatarController({ userEngaged: engaged, awaitingModel: waitingAnswer, receivedCount: received })
  const lastAnswer = [...messages].reverse().find((item) => item.role === "asistente")
  const answerKey = lastAnswer ? `${lastAnswer.id}:${lastAnswer.status}` : null
  const seenAnswer = useRef(answerKey)
  const { setEmotion } = avatar

  // The avatar smiles when an answer arrives and looks confused when it fails; answers already there on opening do not count.
  useEffect(() => {
    if (answerKey === seenAnswer.current) return
    seenAnswer.current = answerKey
    if (lastAnswer?.status === "completado") setEmotion("happy", 0.7)
    else if (lastAnswer?.status === "fallido") setEmotion("confused", 0.7)
  }, [answerKey, lastAnswer?.status, setEmotion])

  useEffect(() => {
    if (sendProblem) setEmotion("confused", 0.7)
  }, [sendProblem, setEmotion])
  const canRestart = available !== null && messages.length > 0 && !waitingAnswer && !restarting.isPending
  const viewed = viewing === null ? undefined : messages.find((item) => item.id === viewing && item.sources.length > 0)

  useEffect(() => {
    if (viewed) {
      sourcesHeading.current?.focus()
      return
    }
    const opener = returnTo.current
    returnTo.current = null
    if (opener) panel.current?.querySelector<HTMLButtonElement>(`[data-sources-for="${CSS.escape(opener)}"]`)?.focus()
  }, [viewed])

  const showSources = (id: string): void => setViewing(id)
  const backToChat = (): void => {
    returnTo.current = viewing
    setViewing(null)
  }

  const send = form.handleSubmit(({ message }) => {
    if (!waitingAnswer) sending.mutate({ text: String(message).trim(), typed: true })
  })

  const sendOnEnter = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || touchScreen()) return
    event.preventDefault()
    void send()
  }

  const close = (): void => {
    onOpenChange(false)
    opener.current?.focus()
  }

  const suggest = (suggestion: string): void => {
    form.setValue("message", suggestion)
    form.setFocus("message")
  }

  if (!open) return null

  return (
    <AssistantWindow
      id={TEACHER_ASSISTANT_PANEL}
      open
      panelRef={panel}
      avatar={<RobotAvatar {...avatar.state} className="h-9 w-11 shrink-0" />}
      actions={
        available ? (
          <IconTooltip label="Nuevo chat">
            {/* The span keeps the tooltip while the button is disabled. */}
            <span className="inline-flex" tabIndex={canRestart ? undefined : 0}>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Nuevo chat" disabled={!canRestart} onClick={() => restarting.mutate()}>
                {restarting.isPending ? <Spinner /> : <MessageSquarePlus aria-hidden="true" />}
              </Button>
            </span>
          </IconTooltip>
        ) : null
      }
      onClose={close}
      onEscape={viewed ? backToChat : undefined}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col" inert={viewed !== undefined}>
          <MessageScrollerProvider defaultScrollPosition="last-anchor">
            <MessageScroller className="min-h-24 flex-1">
              <MessageScrollerViewport aria-label="Conversación con el asistente">
                <MessageScrollerContent className="gap-5 px-4 py-4">
                  {available && !messages.length ? (
                    <MessageScrollerItem>
                      <Empty className="justify-start gap-3 p-0 md:p-0">
                        <EmptyHeader className="max-w-full">
                          <EmptyTitle>¿Con qué te ayudo?</EmptyTitle>
                        </EmptyHeader>
                        <EmptyContent className="max-w-full gap-2" data-suggestions>
                          {(returned ? RETURNED_SUGGESTIONS : SUGGESTIONS).map((suggestion) => (
                            <Button key={suggestion} type="button" variant="outline" className="h-auto w-full justify-start py-2 text-left whitespace-normal" onClick={() => suggest(suggestion)}>
                              <Lightbulb data-icon="inline-start" aria-hidden="true" />
                              {suggestion}
                            </Button>
                          ))}
                        </EmptyContent>
                      </Empty>
                    </MessageScrollerItem>
                  ) : null}
                  {messages.map((item, index) => {
                    const asked = item.role === "usuario"
                    const working = item.status === "pendiente" || item.status === "en_ejecucion"
                    const retry = index === messages.length - 1 && !asked && item.status === "fallido" ? questionBefore(messages, index) : null
                    return (
                      <MessageScrollerItem key={item.id} messageId={item.id} scrollAnchor={asked && index >= messages.length - 2}>
                        <ChatBubble asked={asked} label={asked ? "Yo" : "Asistente IA"}>
                          {!asked && item.status !== "fallido" ? <AnswerSteps steps={item.steps ?? []} since={working ? item.created_at : null} /> : null}
                          {item.content && !asked ? (
                            <AnswerText
                              text={item.content}
                              citation={(n) => {
                                const source = item.sources.find((candidate) => candidate.n === n)
                                return source ? <SourceCitation source={source} onOpen={() => showSources(item.id)} /> : null
                              }}
                            />
                          ) : item.content ? (
                            <p className="break-words whitespace-pre-wrap">{item.content}</p>
                          ) : null}
                          {!asked && item.status === "completado" && item.sources.length > 0 ? (
                            <Button type="button" variant="outline" size="sm" className="w-fit" data-sources-for={item.id} onClick={() => showSources(item.id)}>
                              <Globe data-icon="inline-start" aria-hidden="true" />
                              {pagesLabel(item.sources.length)}
                            </Button>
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
                        </ChatBubble>
                      </MessageScrollerItem>
                    )
                  })}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <IconTooltip label="Ir al final">
                <MessageScrollerButton />
              </IconTooltip>
            </MessageScroller>
          </MessageScrollerProvider>
          <div className="flex shrink-0 flex-col gap-3 border-t px-4 py-3">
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
                  <FieldLabel htmlFor="teacher-assistant-message" className="sr-only">Tu pedido al asistente</FieldLabel>
                  <InputGroup>
                    <InputGroupTextarea
                      id="teacher-assistant-message"
                      {...messageField}
                      rows={2}
                      maxLength={TEACHER_ASSISTANT_MESSAGE_MAX}
                      className="max-h-32"
                      placeholder="Escribe lo que necesitas"
                      aria-invalid={Boolean(messageErrors)}
                      onKeyDown={sendOnEnter}
                      onFocus={() => setEngaged(true)}
                      onBlur={(event) => {
                        setEngaged(false)
                        void messageField.onBlur(event)
                      }}
                    />
                    <InputGroupAddon align="block-end">
                      <InputGroupButton type="submit" variant="default" size="sm" className="ml-auto" disabled={waitingAnswer}>
                        {waitingAnswer ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden="true" />}
                        Enviar
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                  <FieldError errors={messageErrors} />
                </Field>
              </form>
            )}
          </div>
        </div>
        {viewed ? <TeacherSources sources={viewed.sources} headingRef={sourcesHeading} onBack={backToChat} /> : null}
      </div>
    </AssistantWindow>
  )
}
