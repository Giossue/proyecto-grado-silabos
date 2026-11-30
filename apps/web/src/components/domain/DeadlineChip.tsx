"use client"

import { CalendarClock } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import type { DashboardDeadline } from "@/api/dashboard"
import { noticeFor, type Audience } from "@/components/domain/DeadlineBanner"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { pauseNoticeRequests } from "@/lib/pauseNotice"
import { cn } from "@/lib/utils"

type Tone = "notice" | "urgent" | "muted"

const URGENT_DAYS = 3

const chipFor = (deadline: DashboardDeadline, audience: Audience): { label: string; tone: Tone } => {
  const { state, days_until_start: toStart, days_until_due: toDue } = deadline
  if (state === "paused") return { label: "En pausa", tone: "muted" }
  if (state === "closed") return { label: "Finalizada", tone: "muted" }
  if (audience === "coordinador" && deadline.career_pending) return { label: "Sin abrir", tone: "notice" }
  if (state === "overdue") return { label: "Plazo vencido", tone: "urgent" }
  if (state === "upcoming") return { label: toStart === 0 ? "Inicia hoy" : toStart === 1 ? "Inicia mañana" : `Inicia en ${toStart} días`, tone: "notice" }
  const label = toDue === 0 ? "Último día" : toDue === 1 ? "1 día" : `${toDue} días`

  return { label, tone: toDue <= URGENT_DAYS ? "urgent" : "notice" }
}

// The chip sits on the app header, which shares the dark sidebar color: tinted or page-muted colors are unreadable there.
const toneClass: Record<Tone, string> = {
  notice: "border-notice-border bg-notice text-notice-foreground hover:bg-notice/80",
  urgent: "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90",
  muted: "border-sidebar-border bg-sidebar-accent text-sidebar-foreground hover:border-sidebar-ring",
}

export function DeadlineChip({ deadline, audience, className }: { deadline: DashboardDeadline; audience: Audience; className?: string }) {
  const { label, tone } = chipFor(deadline, audience)
  const notice = noticeFor(deadline, audience)
  const [open, setOpen] = useState(false)
  const [requested, setRequested] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const paused = deadline.state === "paused"
  const { headline, detail } = notice

  useEffect(() => {
    if (!paused) return
    return pauseNoticeRequests.subscribe(() => {
      if (trigger.current?.checkVisibility?.() === false) {
        toast.info(headline, { id: "pause-notice", description: detail ?? undefined })
        return
      }
      setRequested(true)
      setOpen(true)
    })
  }, [paused, headline, detail])

  const changeOpen = (next: boolean): void => {
    if (next) setRequested(false)
    setOpen(next)
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          ref={trigger}
          type="button"
          data-tour="deadline"
          data-tone={tone}
          aria-label={`Plazo: ${label}`}
          className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap outline-hidden transition-interactive focus-ring", toneClass[tone], className)}
        >
          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72 text-sm"
        onOpenAutoFocus={requested ? (event) => event.preventDefault() : undefined}
        onCloseAutoFocus={requested ? (event) => event.preventDefault() : undefined}
      >
        <p className="font-medium">{notice.headline}</p>
        {notice.detail ? <p className="mt-1 text-muted-foreground">{notice.detail}</p> : null}
      </PopoverContent>
    </Popover>
  )
}
