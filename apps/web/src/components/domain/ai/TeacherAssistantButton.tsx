"use client"

import { useIsMutating } from "@tanstack/react-query"
import type { Ref } from "react"
import type { TeacherAssistantChat } from "@/api/teacherAssistant"
import { AssistantButton } from "@/components/domain/ai/AssistantWindow"
import { teacherAssistantKeys } from "@/queries/teacherAssistant"

export const TEACHER_ASSISTANT_PANEL = "teacher-assistant-panel"

type TeacherAssistantButtonProps = {
  syllabusId: string
  chat: TeacherAssistantChat | null
  open: boolean
  onClick: () => void
  onIntent?: () => void
  ref?: Ref<HTMLButtonElement>
}

export function TeacherAssistantButton({ syllabusId, chat, open, onClick, onIntent, ref }: TeacherAssistantButtonProps) {
  const sending = useIsMutating({ mutationKey: teacherAssistantKeys.send(syllabusId) }) > 0
  const busy = sending || (chat?.available === true && chat.busy)

  return <AssistantButton ref={ref} open={open} busy={busy} controls={TEACHER_ASSISTANT_PANEL} tour="teacher-assistant" onClick={onClick} onIntent={onIntent} />
}
