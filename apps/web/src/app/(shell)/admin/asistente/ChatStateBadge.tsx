"use client"

import { chatStateLabel, chatStateNote, chatStateTone } from "@silabos/shared/lib/assistantChatState"
import type { AssistantChat } from "@/api/assistantUsage"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { formatDateDisplay } from "@/lib/dateDisplay"

type ChatStateBadgeProps = { chat: Pick<AssistantChat, "state" | "state_reason" | "state_at"> }

export function ChatStateBadge({ chat: { state, state_reason: reason, state_at: at } }: ChatStateBadgeProps) {
  const when = at === null ? "" : ` (${formatDateDisplay(at, { dateStyle: "medium" })})`
  return <StatusBadge label={chatStateLabel(state)} tone={chatStateTone(state)} hint={`${chatStateNote(state, reason)}${when}`} />
}

export function ChatStateLine({ chat }: ChatStateBadgeProps) {
  const { state, state_reason: reason, state_at: at } = chat
  return (
    <>
      <span>Estado:</span>
      {at === null ? <ChatStateBadge chat={chat} /> : <StatusBadge label={chatStateLabel(state)} tone={chatStateTone(state)} />}
      {at === null ? null : (
        <span>
          · {formatDateDisplay(at)} · {chatStateNote(state, reason)}
        </span>
      )}
    </>
  )
}
