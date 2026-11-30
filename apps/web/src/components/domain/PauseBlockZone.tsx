"use client"

import { useRef, type PointerEvent, type ReactNode } from "react"
import { requestPauseNotice } from "@/lib/pauseNotice"
import { useDeadline } from "@/state/deadline"

const BLOCKED = ':disabled, [aria-disabled="true"], [contenteditable="false"], [data-disabled]'

const covers = (element: Element, x: number, y: number): boolean => {
  const box = element.getBoundingClientRect()

  return box.width > 0 && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
}

export function PauseBlockZone({ children, className }: { children: ReactNode; className?: string }) {
  const zone = useRef<HTMLDivElement>(null)
  const { deadline } = useDeadline()
  const paused = deadline?.state === "paused"

  const onPointerUp = (event: PointerEvent): void => {
    if (!paused || event.button !== 0) return
    const blocked = [...(zone.current?.querySelectorAll(BLOCKED) ?? [])].some((element) => covers(element, event.clientX, event.clientY))
    if (blocked) window.setTimeout(requestPauseNotice, 0)
  }

  return (
    <div ref={zone} className={className} onPointerUp={onPointerUp}>
      {children}
    </div>
  )
}
