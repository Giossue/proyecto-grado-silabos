"use client"

import { checklist, type Checklist } from "driver.js/checklist"
import { ListChecks } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { HEADER_ACTION_CLASSES, HeaderActionShape } from "@/components/HeaderShapes"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { setupRoutes } from "@/lib/setupRoutes"
import { toast } from "@/lib/toast"
import { deadlineState } from "@/state/deadline"
import { sessionState, useSession } from "@/state/session"
import { setupChecklistState, useSetupChecklist } from "@/state/setupChecklist"
import "driver.js/dist/checklist.css"

const plain = (text: string): string => text.replace(/\.$/, "")

const seenKey = (): string => {
  const session = sessionState.current.value

  return `setup-checklist-seen:${session?.user?.id}:${session?.active_role?.id}`
}

/** Header button for the setup checklist; a red dot marks pending steps, like unread notifications. */
export function SetupChecklist() {
  const router = useRouter()
  const fullPath = useCurrentFullPath()
  const { session } = useSession()
  const role = session?.active_role?.code ?? ""
  const { setup, steps, start, openRequests, settled } = useSetupChecklist()
  const panel = useRef<Checklist | null>(null)
  const handledRequests = useRef(openRequests)

  const pending = steps.some((step) => !step.done)
  const started = setup?.started === true
  const label = started ? "Pendientes" : "Antes de empezar"
  const before = role === "coordinador" ? "Prepare su carrera; Administración abre el proceso de sílabos" : "Revise estos pasos antes de abrir el proceso de sílabos"
  const signature = JSON.stringify({ setup, role })

  useEffect(() => {
    const point = (key: string): void => {
      const target = setupRoutes[role]?.[key]
      panel.current?.close()
      if (target) router.push(target)
    }

    const wasOpen = panel.current?.isOpen() ?? false
    panel.current?.hide()
    panel.current = null
    if (steps.length === 0) return
    panel.current = checklist({
      id: `setup-${role}`,
      title: started ? label : setup?.title,
      description: started ? "Esta lista no pausa el proceso de sílabos" : before,
      progressText: "{{done}} de {{total}}",
      launcher: false,
      position: "top-right",
      className: "setup-checklist",
      completed: steps.filter((step) => step.done).map((step) => step.key),
      items: steps.map((step) => ({
        id: step.key,
        title: plain(step.label),
        description: step.done ? undefined : plain(step.hint),
        action: () => point(step.key),
        completeWhen: () => step.done,
      })),
    })
    panel.current.show()
    const firstTime = pending && !localStorage.getItem(seenKey())
    if (firstTime) localStorage.setItem(seenKey(), "1")
    if (firstTime || wasOpen) panel.current.open()
    document.querySelector(".setup-checklist .driver-checklist-close-btn")?.setAttribute("aria-label", "Cerrar la lista")
    for (const mark of document.querySelectorAll(".setup-checklist .driver-checklist-sr-only")) {
      if (mark.textContent) mark.textContent = " (completado)"
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  useEffect(() => {
    if (openRequests === handledRequests.current) return
    handledRequests.current = openRequests
    if (pending && panel.current) panel.current.open()
    else if (start && !start.done) toast.info(start.hint)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequests])

  useEffect(() => {
    void deadlineState.refresh()
    void setupChecklistState.refresh()
  }, [fullPath])

  useEffect(() => () => {
    panel.current?.hide()
  }, [])

  if (steps.length === 0) return settled ? null : <HeaderActionShape icon={ListChecks} label="Pendientes" extra="checklist" />

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={HEADER_ACTION_CLASSES}
            aria-label={pending ? `${label}: hay pasos sin completar` : label}
            data-setup-checklist=""
            onClick={() => panel.current?.toggle()}
          >
            <ListChecks aria-hidden="true" />
            <span className="text-xs font-medium sm:hidden" aria-hidden="true">Pendientes</span>
            {pending ? (
              <Badge
                variant="destructive"
                className="absolute top-1 right-1 size-1.5 border-0 p-0 ring-1 ring-background max-sm:top-1.5 max-sm:right-4"
                aria-hidden="true"
              />
            ) : null}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
