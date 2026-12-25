"use client"

import { ClockPlus, LogOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { logout } from "@/api/session"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { clearIntendedRoute, rememberIntendedRoute } from "@/lib/intended-route"
import { navigateTo } from "@/lib/pageReload"
import { settlePendingWork } from "@/lib/pendingWork"
import { paths } from "@/lib/routes"
import { countdown, IDLE_NOTICE, recordActivity, remainingMs, renewSession, warningMs } from "@/lib/sessionActivity"
import { useSignal } from "@/lib/signal"
import { sessionState } from "@/state/session"

const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const

export function SessionExpiryDialog() {
  const router = useRouter()
  const session = useSignal(sessionState.current)
  const minutes = session?.session_minutes ?? null
  const sessionId = session?.session_id ?? null
  const [remaining, setRemaining] = useState<number | null>(null)
  const [working, setWorking] = useState<"extend" | "leave" | null>(null)
  const [failed, setFailed] = useState(false)
  const leaving = useRef(false)

  const leave = async (idle: boolean): Promise<void> => {
    if (leaving.current) return
    leaving.current = true
    setWorking("leave")
    const route = `${window.location.pathname}${window.location.search}${window.location.hash}`
    try {
      await settlePendingWork()
      const result = await logout().catch(() => undefined)
      sessionState.clear()
      if (idle) rememberIntendedRoute(route)
      else clearIntendedRoute()
      if (result?.logout_url) navigateTo(result.logout_url)
      else router.replace(idle ? `${paths.login}?error=${IDLE_NOTICE}` : paths.login)
    } finally {
      leaving.current = false
      setWorking(null)
      setRemaining(null)
    }
  }

  const extend = async (): Promise<void> => {
    if (working !== null || sessionId === null) return
    setWorking("extend")
    setFailed(false)
    try {
      const current = await renewSession(() => sessionState.load(true))
      recordActivity(sessionId, Date.now(), true)
      setRemaining(null)
      if (current === null) router.replace(`${paths.login}?error=${IDLE_NOTICE}`)
    } catch {
      setFailed(true)
    } finally {
      setWorking(null)
    }
  }

  const leaveRef = useRef(leave)
  useEffect(() => {
    leaveRef.current = leave
  })

  useEffect(() => {
    if (minutes === null || sessionId === null) return
    let warned = false

    const check = (): void => {
      const left = remainingMs(sessionId, minutes)
      warned = left <= warningMs(minutes)
      setRemaining(warned ? left : null)
      if (left === 0) void leaveRef.current(true)
    }
    const onActivity = (): void => {
      if (!warned) check()
      if (!warned) recordActivity(sessionId)
    }

    onActivity()
    const timer = window.setInterval(check, 1000)
    document.addEventListener("visibilitychange", check)
    for (const event of ACTIVITY) window.addEventListener(event, onActivity, { passive: true, capture: true })
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
      for (const event of ACTIVITY) window.removeEventListener(event, onActivity, { capture: true })
    }
  }, [minutes, sessionId])

  return (
    <Dialog open={remaining !== null}>
      <DialogContent className="sm:max-w-md" hideClose onEscapeKeyDown={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Su sesión está por cerrarse</DialogTitle>
          <DialogDescription>
            Por inactividad, se cerrará en <span className="font-semibold text-foreground tabular-nums">{countdown(remaining ?? 0)}</span>
          </DialogDescription>
        </DialogHeader>
        {failed ? <FeedbackAlert message="No se pudo extender la sesión. Inténtelo de nuevo" /> : null}
        <DialogFooter className="flex-row justify-center sm:justify-center">
          <Button type="button" disabled={working !== null} onClick={() => void extend()}>
            {working === "extend" ? <Spinner data-icon="inline-start" /> : <ClockPlus data-icon="inline-start" aria-hidden="true" />}
            Extender sesión
          </Button>
          <IconTooltip label="Cerrar sesión">
            <Button type="button" variant="destructive" size="icon" aria-label="Cerrar sesión" disabled={working !== null} onClick={() => void leave(false)}>
              {working === "leave" ? <Spinner /> : <LogOut aria-hidden="true" />}
            </Button>
          </IconTooltip>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
