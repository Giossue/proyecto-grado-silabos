"use client"

import { ArrowLeftRight, LogOut, Moon, Settings, Sun } from "lucide-react"
import Link from "next/link"
import { SCOPE_SWITCH_LABEL, useScopeSwitch } from "@/components/ScopeSwitchButton"
import { UserInfo } from "@/components/UserInfo"
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { useAppearance } from "@/composables/useAppearance"
import { roleSetting } from "@/lib/routes"
import { useSession } from "@/state/session"
import { logoutConfirmOpen } from "@/state/shellDialogs"
import type { User } from "@/types"

export function UserMenuContent({ user }: { user: User }) {
  const { appearance, updateAppearance } = useAppearance()
  const dark = appearance === "dark"
  const { session } = useSession()
  const { canSwitchScope, switchScope } = useScopeSwitch()
  const code = session?.active_role?.code
  const settingsHref = code ? roleSetting(code, "profile") : null

  return (
    <>
      <DropdownMenuLabel className="p-0 font-normal">
        <div className="flex min-w-0 items-start gap-2 px-1 py-1.5 text-left text-sm">
          <UserInfo user={user} showEmail showFullName />
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      {settingsHref ? (
        <DropdownMenuItem asChild>
          <Link href={settingsHref} className="w-full">
            <Settings data-icon="inline-start" aria-hidden="true" />
            Configuración
          </Link>
        </DropdownMenuItem>
      ) : null}
      {canSwitchScope ? (
        <DropdownMenuItem data-test="switch-scope-menu" className="sm:hidden" onSelect={() => void switchScope()}>
          <ArrowLeftRight data-icon="inline-start" aria-hidden="true" />
          {SCOPE_SWITCH_LABEL}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onSelect={() => updateAppearance(dark ? "light" : "dark")}>
        {dark ? <Sun data-icon="inline-start" aria-hidden="true" /> : <Moon data-icon="inline-start" aria-hidden="true" />}
        {dark ? "Tema claro" : "Tema oscuro"}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" className="w-full" data-test="logout-button" onSelect={() => { logoutConfirmOpen.value = true }}>
        <LogOut data-icon="inline-start" aria-hidden="true" />
        Cerrar sesión
      </DropdownMenuItem>
    </>
  )
}
