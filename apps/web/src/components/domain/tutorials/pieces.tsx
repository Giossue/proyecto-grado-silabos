import { Calendar, Check, type LucideIcon } from "lucide-react"
import { Fragment, type ReactNode } from "react"
import { visibleStatusLabel, visibleStatusTone, type SyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"
import { cn } from "@/lib/utils"

export type Station = { name: string; task: string; icon: LucideIcon }

export function SceneRoute({ stations }: { stations: Station[] }) {
  const side = `${50 / stations.length}%`
  return (
    <div className="absolute inset-x-[8em] top-[1em] flex group-data-compact/stage:inset-x-0">
      <div data-part="station" className="invisible absolute top-[0.72em] h-[0.16em] rounded-full bg-sidebar-foreground/20 group-data-compact/stage:top-[1em] group-data-compact/stage:h-[0.2em]" style={{ left: side, right: side }}>
        <div data-part="route-line" className="size-full origin-left scale-x-0 rounded-full bg-sidebar-indicator" />
      </div>
      {stations.map((station, index) => (
        <div key={`${station.name}-${index}`} data-part="station" className="invisible relative flex flex-1 flex-col items-center gap-[0.3em] text-center">
          <div data-part={`station-${index}`} className="relative size-[1.6em] group-data-compact/stage:size-[2.2em]">
            <span className="absolute inset-0 flex items-center justify-center rounded-full border-[0.12em] border-sidebar-foreground/40 bg-sidebar">
              <station.icon className="size-[0.85em] opacity-70 group-data-compact/stage:size-[1.1em]" />
            </span>
            <span data-part={`station-active-${index}`} className="invisible absolute inset-0 flex items-center justify-center rounded-full bg-sidebar-foreground text-sidebar">
              <station.icon className="size-[0.85em] group-data-compact/stage:size-[1.1em]" />
            </span>
            <span data-part={`station-done-${index}`} className="invisible absolute inset-0 flex items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
              <Check className="size-[0.9em] group-data-compact/stage:size-[1.2em]" strokeWidth={3} />
            </span>
          </div>
          <div className="leading-tight">
            <div className="text-[0.72em] font-semibold group-data-compact/stage:text-[0.85em]">{station.name}</div>
            <div className="text-[0.64em] opacity-75 group-data-compact/stage:text-[0.72em]">{station.task}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function SceneCaptions({ captions }: { captions: string[] }) {
  return (
    <div className="absolute inset-x-[2em] top-[5.2em] h-[3.8em] group-data-compact/stage:top-[5.7em] group-data-compact/stage:inset-x-[1em] group-data-compact/stage:h-[5.4em]">
      {captions.map((caption) => (
        <p key={caption} data-part="caption" className="invisible absolute inset-0 flex items-center justify-center text-center text-[1.5em] leading-[1.2] font-medium text-balance group-data-compact/stage:text-[1.4em]">
          {caption}
        </p>
      ))}
    </div>
  )
}

export function SceneWindow({ part, className, children }: { part: string; className?: string; children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 top-[9.5em] bottom-[0.5em] flex items-center justify-center group-data-compact/stage:top-[11.2em]">
      <div data-part={part} className={cn("invisible flex w-[40em] flex-col overflow-hidden gap-[0.9em] rounded-[0.5em] bg-card p-[1.2em] text-card-foreground shadow-modal group-data-compact/stage:w-[32em]", className)}>
        {children}
      </div>
    </div>
  )
}

export function ScenePaper() {
  return (
    <div className="absolute inset-x-0 top-[9.5em] bottom-[0.5em] flex items-center justify-center group-data-compact/stage:top-[11.2em]">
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

const QR_SIDE = 21
const QR_WAVES = 6
const QR_CORNERS = [
  [0, 0],
  [QR_SIDE - 7, 0],
  [0, QR_SIDE - 7],
] as const

const nearCorner = (x: number, y: number): boolean => QR_CORNERS.some(([left, top]) => x >= left - 1 && x <= left + 7 && y >= top - 1 && y <= top + 7)

const qrWaves = (seed: number): string[] => {
  const waves = Array.from({ length: QR_WAVES }, () => "")
  let state = seed * 7919 + 17
  for (let y = 0; y < QR_SIDE; y++) {
    for (let x = 0; x < QR_SIDE; x++) {
      state = (state * 48271) % 2147483647
      if (nearCorner(x, y) || state % 100 >= 48) continue
      waves[Math.floor(state / 100) % QR_WAVES] += `M${x} ${y}h1v1h-1z`
    }
  }
  return waves
}

function SceneQr({ seed }: { seed: number }) {
  return (
    <svg viewBox={`-1 -1 ${QR_SIDE + 2} ${QR_SIDE + 2}`} className="size-[3.6em] shrink-0 rounded-[0.2em] border-[0.08em] border-border fill-foreground" shapeRendering="crispEdges">
      <g data-qr="">
        {QR_CORNERS.map(([x, y]) => (
          <path key={`${x}-${y}`} fillRule="evenodd" d={`M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`} />
        ))}
      </g>
      {qrWaves(seed).map((wave, index) => (
        <path key={index} data-qr="" d={wave} />
      ))}
    </svg>
  )
}

export function SceneSignature({ part, label, seed = 1, column = false, className }: { part: string; label: string; seed?: number; column?: boolean; className?: string }) {
  return (
    <div data-part={part} className={cn("flex items-center gap-[0.6em]", column && "flex-col gap-[0.3em] text-center", className)}>
      <SceneQr seed={seed} />
      <span className="flex flex-col leading-tight">
        <span className="text-[0.85em] font-semibold">{label}</span>
        <span className="text-[0.72em] whitespace-nowrap text-muted-foreground">Firma electrónica</span>
      </span>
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
