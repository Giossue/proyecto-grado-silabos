"use client"

import { CpuAi, X } from "lucide-react"
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from "react"
import { createPortal } from "react-dom"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

const TITLE = "Asistente IA"
const CLOSE_FALLBACK_MS = 400

/** Place next to the app content where the open window is drawn; without it the window is drawn in place. */
export const AssistantDock = createContext<HTMLElement | null>(null)

type DockedPanelProps = {
  id: string
  title: string
  open: boolean
  avatar?: ReactNode
  actions?: ReactNode
  onClose: () => void
  /** Runs instead of closing when Escape is pressed, e.g. to leave an inner view first. */
  onEscape?: () => void
  panelRef?: RefObject<HTMLElement | null>
  children: ReactNode
}

export function DockedPanel({ id, title, open, avatar, actions, onClose, onEscape, panelRef, children }: DockedPanelProps) {
  const dock = useContext(AssistantDock)
  const ownPanel = useRef<HTMLElement>(null)
  const panel = panelRef ?? ownPanel
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  const closing = shown && !open

  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open, panel])

  useEffect(() => {
    const element = panel.current
    if (!closing || !element) return
    const hide = (event?: Event): void => {
      if (!event || event.target === element) setShown(false)
    }
    const timer = window.setTimeout(hide, CLOSE_FALLBACK_MS)
    element.addEventListener("animationend", hide)
    return () => {
      window.clearTimeout(timer)
      element.removeEventListener("animationend", hide)
    }
  }, [closing, panel])

  const content = (
    <aside
      ref={panel}
      id={id}
      tabIndex={-1}
      aria-label={title}
      data-assistant-window={shown ? "" : undefined}
      inert={closing || undefined}
      style={shown ? undefined : { display: "none" }}
      className={cn(
        "fixed inset-0 scroll-lock-offset z-50 flex min-h-0 min-w-0 flex-col bg-card pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-card-foreground outline-hidden sm:max-xl:pb-20 xl:static xl:z-auto xl:w-(--layout-assistant-width) xl:shrink-0 xl:border-l xl:pt-0 xl:pb-0 duration-(--motion-duration-slow)",
        closing ? "animate-out fade-out-0 slide-out-to-right-8 ease-in" : "animate-in fade-in-0 slide-in-from-right-8 ease-out",
      )}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return
        if (onEscape) onEscape()
        else onClose()
      }}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-3">
        {avatar}
        <h2 className="flex-auto font-semibold whitespace-nowrap">{title}</h2>
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <IconTooltip label="Cerrar">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={onClose}>
              <X aria-hidden="true" />
            </Button>
          </IconTooltip>
        </div>
      </header>
      {children}
    </aside>
  )

  return dock ? createPortal(content, dock) : content
}

type AssistantWindowProps = Omit<DockedPanelProps, "title">

export function AssistantWindow(props: AssistantWindowProps) {
  return <DockedPanel {...props} title={TITLE} />
}

type AssistantButtonProps = {
  open: boolean
  busy?: boolean
  controls: string
  tour: string
  size?: "default" | "sm"
  className?: string
  onClick: () => void
  onIntent?: () => void
  ref?: Ref<HTMLButtonElement>
}

export function AssistantButton({ open, busy = false, controls, tour, size = "default", className, onClick, onIntent, ref }: AssistantButtonProps) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size={size}
      className={cn("ai-button", className)}
      data-tour={tour}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      onClick={onClick}
      onFocus={onIntent}
      onPointerEnter={onIntent}
    >
      {busy ? <Spinner data-icon="inline-start" /> : <CpuAi data-icon="inline-start" aria-hidden="true" />}
      {TITLE}
    </Button>
  )
}
