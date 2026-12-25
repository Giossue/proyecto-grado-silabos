"use client"

import { ArrowLeftRight } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { leaveActiveRole } from "@/api/session"
import { Spinner } from "@/components/ui/spinner"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { settlePendingWork } from "@/lib/pendingWork"
import { paths } from "@/lib/routes"
import { sessionState, useSession } from "@/state/session"

export const SCOPE_SWITCH_LABEL = "Cambiar carrera o rol"

export function useScopeSwitch(): { canSwitchScope: boolean; switchScope: () => Promise<void> } {
  const router = useRouter()
  const { session } = useSession()
  const canSwitchScope = session?.active_role != null && (session?.available_roles.length ?? 0) > 1

  const switchScope = async (): Promise<void> => {
    await settlePendingWork()
    sessionState.replace(await leaveActiveRole())
    router.push(paths.roleSelection)
  }

  return { canSwitchScope, switchScope }
}

export function ScopeSwitchButton() {
  const { canSwitchScope, switchScope } = useScopeSwitch()
  const [switching, setSwitching] = useState(false)
  if (!canSwitchScope) return null

  const change = async (): Promise<void> => {
    if (switching) return
    setSwitching(true)
    try {
      await switchScope()
    } finally {
      setSwitching(false)
    }
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" data-test="switch-scope" className="rounded-full" aria-label={SCOPE_SWITCH_LABEL} aria-busy={switching || undefined} onClick={() => void change()}>
            {switching ? <Spinner /> : <ArrowLeftRight aria-hidden="true" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{SCOPE_SWITCH_LABEL}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
