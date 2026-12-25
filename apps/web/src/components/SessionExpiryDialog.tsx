"use client"

import { ClockPlus, LogOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { logout } from "@/api/session"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { clearIntendedRoute, rememberIntendedRoute } from "@/lib/intended-route"
import { navigateTo, reloadPage } from "@/lib/pageReload"
import { settlePendingWork } from "@/lib/pendingWork"
import { paths } from "@/lib/routes"
import { countdown, IDLE_NOTICE, recordActivity, remainingMs, renewSession, supplanted, warningMs, watchActivity } from "@/lib/sessionActivity"
import { useSignal } from "@/lib/signal"
import { forgetUnsavedAnswers, hasUnsavedAnswers } from "@/lib/unsavedAnswers"
import { sessionState } from "@/state/session"

const NOT_EXTENDED = "No se pudo extender la sesión. Inténtelo de nuevo"
const NOT_CLOSED = "La sesión sigue abierta: no se pudo cerrar. Inténtelo de nuevo"

/** Un 401 dice que el servidor ya la había cerrado; cualquier otro fallo la deja abierta. */
const closeOnServer = async (): Promise<{ closed: boolean; address?: string }> => {
  try {
    return { closed: true, address: (await logout())?.logout_url }
  } catch (reason) {
    return { closed: reason instanceof ApiError && reason.status === 401 }
  }
}

export function SessionExpiryDialog() {
  const router = useRouter()
  const session = useSignal(sessionState.current)
  const minutes = session?.session_minutes ?? null
  const sessionId = session?.session_id ?? null
  const [remaining, setRemaining] = useState<number | null>(null)
  const [working, setWorking] = useState<"extend" | "leave" | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  const leaving = useRef(false)

  const leave = async (idle: boolean): Promise<void> => {
    if (leaving.current) return
    leaving.current = true
    setWorking("leave")
    setProblem(null)
    const userId = session?.user.id
    const route = `${window.location.pathname}${window.location.search}${window.location.hash}`
    try {
      await settlePendingWork()
      if (!idle && userId && !unsaved && hasUnsavedAnswers(userId)) {
        setUnsaved(true)
        return
      }
      const { closed, address } = await closeOnServer()
      if (!closed && !idle) {
        setProblem(NOT_CLOSED)
        return
      }
      if (!idle && userId) forgetUnsavedAnswers(userId)
      sessionState.clear({ keepActivity: !closed })
      if (idle) rememberIntendedRoute(route)
      else clearIntendedRoute()
      setRemaining(null)
      if (address) navigateTo(address)
      else router.replace(idle ? `${paths.login}?error=${IDLE_NOTICE}` : paths.login)
    } finally {
      leaving.current = false
      setWorking(null)
    }
  }

  const extend = async (): Promise<void> => {
    if (working !== null || sessionId === null) return
    setWorking("extend")
    setProblem(null)
    setUnsaved(false)
    try {
      const current = await renewSession(() => sessionState.load(true))
      recordActivity(sessionId, Date.now(), true)
      setRemaining(null)
      if (current === null) router.replace(`${paths.login}?error=${IDLE_NOTICE}`)
    } catch {
      setProblem(NOT_EXTENDED)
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
    let gone = false

    const check = (): void => {
      if (gone) return
      if (supplanted(sessionId)) {
        gone = true
        reloadPage()
        return
      }
      const left = remainingMs(sessionId, minutes)
      warned = left <= warningMs(minutes)
      setRemaining(warned ? left : null)
      if (left === 0) void leaveRef.current(true)
    }
    const onActivity = (): void => {
      if (!warned) check()
      if (!warned && !gone) recordActivity(sessionId)
    }

    onActivity()
    const activity = watchActivity(onActivity)
    const timer = window.setInterval(() => {
      activity.scan()
      check()
    }, 1000)
    document.addEventListener("visibilitychange", check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
      activity.stop()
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
        {problem ? <FeedbackAlert message={problem} /> : null}
        {unsaved ? <FeedbackAlert message="Hay respuestas de un sílabo que no se pudieron guardar. Si cierra sesión en este equipo, las perderá" /> : null}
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
