import { Calendar, Check, type LucideIcon } from "lucide-react"
import { Fragment, type ReactNode } from "react"
import { visibleStatusLabel, visibleStatusTone, type SyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"
import { cn } from "@/lib/utils"

export type Station = { name: string; task: string; icon: LucideIcon }

export function SceneRoute({ stations }: { stations: Station[] }) {
  const side = `${50 / stations.length}%`
  return (
    <div className="absolute inset-x-[2em] top-[1em] flex group-data-compact/stage:inset-x-0">
      <div data-part="station" className="invisible absolute top-[1em] h-[0.2em] rounded-full bg-sidebar-foreground/20" style={{ left: side, right: side }}>
        <div data-part="route-line" className="size-full origin-left scale-x-0 rounded-full bg-sidebar-indicator" />
      </div>
      {stations.map((station, index) => (
        <div key={`${station.name}-${index}`} data-part="station" className="invisible relative flex flex-1 flex-col items-center gap-[0.3em] text-center">
          <div data-part={`station-${index}`} className="relative size-[2.2em]">
            <span className="absolute inset-0 flex items-center justify-center rounded-full border-[0.12em] border-sidebar-foreground/40 bg-sidebar">
              <station.icon className="size-[1.1em] opacity-70" />
            </span>
            <span data-part={`station-active-${index}`} className="invisible absolute inset-0 flex items-center justify-center rounded-full bg-sidebar-foreground text-sidebar">
              <station.icon className="size-[1.1em]" />
            </span>
            <span data-part={`station-done-${index}`} className="invisible absolute inset-0 flex items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
              <Check className="size-[1.2em]" strokeWidth={3} />
            </span>
          </div>
          <div className="leading-tight">
            <div className="text-[0.85em] font-semibold">{station.name}</div>
            <div className="text-[0.72em] opacity-75">{station.task}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function SceneCaptions({ captions }: { captions: string[] }) {
  return (
    <div className="absolute inset-x-[2em] top-[5.7em] h-[3.2em] group-data-compact/stage:inset-x-[1em] group-data-compact/stage:h-[5.4em]">
      {captions.map((caption) => (
        <p key={caption} data-part="caption" className="invisible absolute inset-0 flex items-center justify-center text-center text-[1.15em] leading-[1.3] font-medium text-balance group-data-compact/stage:text-[1.4em] group-data-compact/stage:leading-[1.2]">
          {caption}
        </p>
      ))}
    </div>
  )
}

export function SceneWindow({ part, className, children }: { part: string; className?: string; children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 top-[9.2em] bottom-[0.6em] flex items-center justify-center group-data-compact/stage:top-[11.2em]">
      <div data-part={part} className={cn("invisible flex w-[40em] flex-col overflow-hidden gap-[0.9em] rounded-[0.5em] bg-card p-[1.2em] text-card-foreground shadow-modal group-data-compact/stage:w-[32em]", className)}>
        {children}
      </div>
    </div>
  )
}

export function ScenePaper() {
  return (
    <div className="absolute inset-x-0 top-[9.2em] bottom-[0.6em] flex items-center justify-center group-data-compact/stage:top-[11.2em]">
      <div data-part="paper" className="invisible flex w-[6em] flex-col gap-[1em] rounded-[0.3em] bg-card p-[0.9em] text-card-foreground shadow-modal">
        <SceneBars widths={["55%", "100%", "85%"]} />
        <SceneBars widths={["95%", "70%"]} />
      </div>
    </div>
  )
}

export function SceneHeader({ title, status, actions, stacked = false }: { title: string; status: ReactNode; actions?: ReactNode; stacked?: boolean }) {
  return (
    <div className={cn("flex items-start justify-between gap-[1em]", stacked && "group-data-compact/stage:flex-col")}>
      <div className={cn("flex flex-col gap-[0.4em]", stacked && "w-0 flex-1 gap-[0.75em] group-data-compact/stage:w-auto")}>
        <div className="font-heading text-[1.35em] leading-tight font-semibold">{title}</div>
        {status}
      </div>
      {actions ? <div className="flex gap-[0.6em]">{actions}</div> : null}
    </div>
  )
}

const TONES = {
  neutral: "border-border bg-muted text-muted-foreground",
  info: "border-transparent bg-info-soft text-info-soft-foreground",
  warning: "border-transparent bg-warning-soft text-warning-soft-foreground",
  danger: "border-transparent bg-destructive-soft text-destructive-soft-foreground",
  success: "border-transparent bg-success-soft text-success-soft-foreground",
} as const

export function SceneStatus({ part, statuses }: { part: string; statuses: SyllabusVisibleStatus[] }) {
  return (
    <div className="grid justify-items-start">
      {statuses.map((status, index) => (
        <span
          key={status}
          data-part={part}
          className={cn(
            "col-start-1 row-start-1 rounded-full border-[0.08em] px-[0.8em] py-[0.15em] text-[0.85em] font-medium whitespace-nowrap",
            TONES[visibleStatusTone(status)],
            index > 0 && "invisible",
          )}
        >
          {visibleStatusLabel(status)}
        </span>
      ))}
    </div>
  )
}

export function SceneButton({ part, icon: Icon, outline = false, destructive = false, children }: { part?: string; icon?: LucideIcon; outline?: boolean; destructive?: boolean; children: ReactNode }) {
  return (
    <span
      data-part={part}
      className={cn(
        "inline-flex h-[2.3em] shrink-0 items-center gap-[0.45em] rounded-[0.3em] border-[0.08em] px-[0.8em] text-[0.95em] font-medium whitespace-nowrap",
        outline ? "border-border bg-control" : destructive ? "border-transparent bg-destructive text-destructive-foreground" : "border-transparent bg-button-primary text-button-primary-foreground",
      )}
    >
      {Icon ? <Icon className="size-[1.15em]" /> : null}
      {children}
    </span>
  )
}

export function SceneSteps({ part, count, done = 0 }: { part: string; count: number; done?: number }) {
  return (
    <div className="flex items-center">
      {Array.from({ length: count }, (_, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <span className="relative h-[0.14em] flex-1 bg-input">
              <span data-part={`${part}-link`} className={cn("absolute inset-0 origin-left bg-primary", index > done && "scale-x-0")} />
            </span>
          ) : null}
          <span className="relative flex size-[2.1em] items-center justify-center rounded-full border-[0.1em] border-input text-[0.95em] font-semibold tabular-nums">
            {index + 1}
            <span data-part={`${part}-done`} className={cn("absolute -inset-[0.1em] flex items-center justify-center rounded-full bg-primary text-primary-foreground", index >= done && "invisible")}>
              <Check className="size-[1.2em]" strokeWidth={3} />
            </span>
          </span>
        </Fragment>
      ))}
    </div>
  )
}

export function SceneBars({ widths, className }: { widths: string[]; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-[0.55em]", className)}>
      {widths.map((width, index) => (
        <span key={index} className="h-[0.5em] rounded-full bg-foreground/15" style={{ width }} />
      ))}
    </div>
  )
}

const STROKES = [
  "M4 30 C14 4 24 6 20 26 C17 40 8 38 14 26 C22 12 34 16 32 28 C31 36 40 32 44 22 C48 14 52 20 49 28 C47 35 58 32 64 20 C69 12 73 20 68 29 C78 31 92 24 116 16",
  "M6 14 C22 8 34 10 26 22 C19 32 8 36 12 28 C20 16 38 14 36 27 C35 36 46 30 50 20 C54 12 60 20 55 30 C64 34 70 12 78 14 C84 16 72 32 82 30 C94 27 98 18 114 24",
  "M8 32 C8 14 16 4 22 10 C28 18 12 28 26 28 C38 28 36 12 44 14 C52 17 40 33 52 31 C62 29 60 15 68 17 C76 20 66 33 78 30 C90 27 100 12 112 10",
]

export function SceneSignature({ part, label, stroke = 0, className }: { part: string; label: string; stroke?: number; className?: string }) {
  return (
    <div data-part={part} className={cn("flex w-[9em] flex-col items-center", className)}>
      <svg viewBox="0 0 120 42" fill="none" className="h-[2.1em] w-full overflow-visible text-primary-readable">
        <path d={STROKES[stroke % STROKES.length]} pathLength={1} strokeDasharray="1 1.1" strokeDashoffset={1} stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="w-full border-t-[0.08em] border-foreground/40 pt-[0.25em] text-center text-[0.8em] text-muted-foreground">{label}</span>
    </div>
  )
}

export function SceneCursor() {
  return (
    <>
      <span data-part="ripple" className="invisible absolute top-[-2em] left-[-2em] size-[4em] rounded-full bg-chart-2" />
      <svg data-part="cursor" viewBox="0 0 24 24" className="invisible absolute top-0 left-0 size-[2em] origin-top-left drop-shadow-md">
        <path d="M1 1 L1 18.5 L5.8 14.2 L9 21.5 L12.4 20 L9.2 12.9 L15.6 12.6 Z" className="fill-foreground stroke-card" strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
    </>
  )
}

export function SceneTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-[1em]">
      <div className="font-heading text-[1.3em] leading-tight font-semibold">{children}</div>
      {action}
    </div>
  )
}

export function SceneFooter({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-[0.6em]">{children}</div>
}

export function SceneField({ label, required = false, aside, className, children }: { label: string; required?: boolean; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[0.45em]">
      <div className="flex min-h-[1.5em] items-center justify-between gap-[0.6em]">
        <span className="text-[0.95em] font-semibold">
          {label}
          {required ? <span className="text-destructive-text"> *</span> : null}
        </span>
        {aside}
      </div>
      <div className={cn("flex h-[4.6em] flex-col justify-center gap-[0.35em] rounded-[0.3em] border-[0.08em] border-input bg-control px-[0.9em]", className)}>{children}</div>
    </div>
  )
}

export function SceneTyped({ part, children }: { part: string; children: string }) {
  return (
    <span data-part={part} className="w-fit whitespace-nowrap">
      {children}
    </span>
  )
}

export function SceneDate({ part, label, value }: { part: string; label: string; value: string }) {
  return (
    <SceneField label={label} required className="h-[2.5em] flex-row items-center justify-start gap-[0.6em]">
      <Calendar className="size-[1.1em] shrink-0 text-muted-foreground" />
      <span data-part={part} className="invisible flex-1 whitespace-nowrap">
        {value}
      </span>
    </SceneField>
  )
}

export function SceneCheckbox({ part, children }: { part: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-[0.6em]">
      <span className="relative size-[1.3em] shrink-0 rounded-[0.2em] border-[0.1em] border-input">
        <span data-part={part} className="invisible absolute -inset-[0.1em] flex items-center justify-center rounded-[0.2em] bg-primary text-primary-foreground">
          <Check className="size-[1em]" strokeWidth={3} />
        </span>
      </span>
      <span>{children}</span>
    </div>
  )
}

export function SceneMark({ part, icon: Icon = Check, tone = "success", className }: { part: string; icon?: LucideIcon; tone?: "success" | "danger"; className?: string }) {
  return (
    <span data-part={part} className={cn("invisible flex size-[1.7em] shrink-0 items-center justify-center rounded-full", TONES[tone], className)}>
      <Icon className="size-[1.1em]" strokeWidth={2.6} />
    </span>
  )
}

export function SceneChip({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return <span className={cn("w-fit rounded-full border-[0.08em] px-[0.8em] py-[0.15em] text-[0.85em] font-medium whitespace-nowrap", TONES[tone])}>{children}</span>
}

export function SceneTable({ part, heads, rows }: { part: string; heads: string[]; rows: ReactNode[][] }) {
  const columns = { gridTemplateColumns: `1.3fr ${heads.slice(1).map(() => "1fr").join(" ")}` }
  return (
    <div className="overflow-hidden rounded-[0.3em] border-[0.08em] border-border">
      <div className="grid gap-[0.8em] bg-muted px-[1em] py-[0.6em] text-[0.9em] font-semibold" style={columns}>
        {heads.map((head) => (
          <span key={head}>{head}</span>
        ))}
      </div>
      {rows.map((cells, index) => (
        <div key={index} data-part={`${part}-${index}`} className="grid min-h-[3em] items-center gap-[0.8em] border-t-[0.08em] border-border bg-card px-[1em]" style={columns}>
          {cells.map((cell, column) => (
            <span key={column} className={cn("min-w-0", column === 0 && "font-medium")}>
              {cell}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}
