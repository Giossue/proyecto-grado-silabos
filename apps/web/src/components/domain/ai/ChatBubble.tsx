import type { ReactNode } from "react"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Message, MessageContent } from "@/components/ui/message"

type ChatBubbleProps = { asked: boolean; label: string; children?: ReactNode }

export function ChatBubble({ asked, label, children }: ChatBubbleProps) {
  const align = asked ? "end" : "start"
  return (
    <Message align={align}>
      <MessageContent>
        <Bubble
          variant="secondary"
          align={align}
          className={asked ? "max-w-[85%]" : "w-full max-w-full *:data-[slot=bubble-content]:w-full *:data-[slot=bubble-content]:bg-[color-mix(in_oklab,var(--avatar-body)_14%,var(--card))]"}
        >
          <BubbleContent className="flex flex-col gap-2 px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            {children}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}
