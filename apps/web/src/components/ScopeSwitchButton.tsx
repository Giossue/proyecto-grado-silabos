"use client"

import { Building2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { leaveActiveRole } from "@/api/session"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { paths } from "@/lib/routes"
import { sessionState, useSession } from "@/state/session"

export const SCOPE_SWITCH_LABEL = "Cambiar carrera o rol"

export function useScopeSwitch(): { canSwitchScope: boolean; switchScope: () => Promise<void> } {
  const router = useRouter()
  const { session } = useSession()
  const canSwitchScope = session?.active_role != null && (session?.available_roles.length ?? 0) > 1

  const switchScope = async (): Promise<void> => {
    sessionState.replace(await leaveActiveRole())
    router.push(paths.roleSelection)
  }

  return { canSwitchScope, switchScope }
}

export function ScopeSwitchButton() {
  const { canSwitchScope, switchScope } = useScopeSwitch()
  if (!canSwitchScope) return null

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="sm" data-test="switch-scope" className="rounded-full max-xl:w-(--control-height-sm) max-xl:px-0" aria-label={SCOPE_SWITCH_LABEL} onClick={() => void switchScope()}>
            <Building2 data-icon="inline-start" aria-hidden="true" />
            <span className="max-xl:sr-only" aria-hidden="true">
              {SCOPE_SWITCH_LABEL}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent className="xl:hidden">{SCOPE_SWITCH_LABEL}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
