"use client"

import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { roleHome } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { settingsReturn } from "@/state/settingsReturn"

const CONTENT_WIDTH = 576

export function SettingsLayout({ children }: { children?: ReactNode }) {
  const router = useRouter()
  const goBack = (): void => {
    router.push(settingsReturn.value ?? roleHome(sessionState.current.value?.active_role?.code))
  }

  return (
    <PageFrame
      title="Configuración"
      description="Administre su cuenta, su seguridad y sus avisos"
      size="wide"
      headerWidth={CONTENT_WIDTH}
      eyebrow={<Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={goBack}><ArrowLeft aria-hidden="true" />Volver</Button>}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <div className="mx-auto flex w-full min-w-0 flex-col gap-4" style={{ maxWidth: `${CONTENT_WIDTH}px` }}>
          {children}
        </div>
      </div>
    </PageFrame>
  )
}
