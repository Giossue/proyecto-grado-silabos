"use client"

import { checklist, type Checklist } from "driver.js/checklist"
import { ListChecks } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { HEADER_ACTION_CLASSES, HEADER_DOT_CLASSES, HeaderActionShape } from "@/components/HeaderShapes"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { setupRoutes } from "@/lib/setupRoutes"
import { toast } from "@/lib/toast"
import { deadlineState } from "@/state/deadline"
import { checklistSeen, rememberChecklist } from "@/lib/seenChecklists"
import { sessionState, useSession } from "@/state/session"
import { setupChecklistState, useSetupChecklist } from "@/state/setupChecklist"
import "driver.js/dist/checklist.css"

const plain = (text: string): string => text.replace(/\.$/, "")

const viewer = (): string => {
  const session = sessionState.current.value

  return `${session?.user?.id}:${session?.active_role?.id}`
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
  const careerSetup = started ? "Configuración de la carrera para el proceso en curso" : "Configuración de la carrera previa al proceso de sílabos"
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
      description: role === "coordinador" ? careerSetup : "Requisitos para abrir el proceso de sílabos",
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
    const firstTime = pending && !checklistSeen(viewer())
    if (firstTime) rememberChecklist(viewer())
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

  if (steps.length === 0) return settled ? null : <HeaderActionShape icon={ListChecks} extra="checklist" />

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
            {pending ? (
              <Badge
                variant="destructive"
                className={HEADER_DOT_CLASSES}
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
