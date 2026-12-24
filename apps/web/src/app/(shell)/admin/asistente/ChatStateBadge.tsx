"use client"

import { chatStateLabel, chatStateNote, chatStateTone } from "@silabos/shared/lib/assistantChatState"
import type { AssistantConversationChat } from "@/api/assistantUsage"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { formatDateDisplay } from "@/lib/dateDisplay"

type ChatStateBadgeProps = { chat: Pick<AssistantConversationChat, "state" | "state_reason" | "state_at"> }

export function ChatStateBadge({ chat: { state, state_reason: reason, state_at: at } }: ChatStateBadgeProps) {
  const when = at === null ? "" : ` (${formatDateDisplay(at, { dateStyle: "medium" })})`
  return <StatusBadge label={chatStateLabel(state)} tone={chatStateTone(state)} hint={`${chatStateNote(state, reason)}${when}`} />
}
