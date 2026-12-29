"use client"

import { navigateTo } from "@/lib/pageReload"
import { LogOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { logout } from "@/api/session"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { clearIntendedRoute } from "@/lib/intended-route"
import { paths } from "@/lib/routes"
import { useSignal } from "@/lib/signal"
import { sessionState } from "@/state/session"
import { settlePendingWork } from "@/lib/pendingWork"
import { forgetUnsentWork, lostOnLogout } from "@/lib/unsentWork"
import { logoutConfirmOpen } from "@/state/shellDialogs"

export function LogoutConfirmDialog() {
  const router = useRouter()
  const open = useSignal(logoutConfirmOpen)
  const [leaving, setLeaving] = useState(false)
  const [lost, setLost] = useState<string | null>(null)

  const changeOpen = (value: boolean): void => {
    setLost(null)
    logoutConfirmOpen.value = value
  }

  const confirmLogout = async (): Promise<void> => {
    setLeaving(true)
    try {
      const userId = sessionState.current.value?.user.id
      await settlePendingWork()
      const losing = userId && lost === null ? lostOnLogout(userId) : null
      if (losing) {
        setLost(losing)
        return
      }
      const result = await logout()
      if (userId) forgetUnsentWork(userId)
      sessionState.clear()
      clearIntendedRoute()
      changeOpen(false)
      if (result?.logout_url) navigateTo(result.logout_url)
      else router.replace(paths.login)
    } finally {
      setLeaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Cerrar sesión?</DialogTitle>
          <DialogDescription>
            {lost ?? "Deberá ingresar de nuevo para usar el sistema"}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={leaving} onClick={() => changeOpen(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" disabled={leaving} onClick={() => void confirmLogout()}>
            {leaving ? <Spinner data-icon="inline-start" /> : <LogOut data-icon="inline-start" aria-hidden="true" />}
            Cerrar sesión
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
