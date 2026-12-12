"use client"

import { ArrowLeft, Bell, Server, ShieldCheck, UserRound, type LucideIcon } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { areaEmailNotices, areaForPath, areaSetting, paths, roleHome } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { settingsReturn } from "@/state/settingsReturn"

const CONTENT_WIDTH = 576

type SettingsNavItem = { title: string; href: string; icon: LucideIcon }

export function SettingsLayout({ loading, children }: { loading?: boolean; children?: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const area = areaForPath(pathname)
  const emailNotices = area ? areaEmailNotices(area) : null
  const sidebarNavItems: SettingsNavItem[] = [
    { title: "Perfil", href: area ? areaSetting(area, "profile") : paths.configuration.profile, icon: UserRound },
    { title: "Seguridad", href: area ? areaSetting(area, "security") : paths.configuration.security, icon: ShieldCheck },
    ...(emailNotices ? [{ title: "Notificaciones", href: emailNotices, icon: Bell }] : []),
    ...(area === "admin" ? [{ title: "Sistema", href: paths.admin.system, icon: Server }] : []),
  ]

  const go = (href: string): void => {
    if (href !== pathname) router.push(href)
  }

  const goBack = (): void => {
    router.push(settingsReturn.value ?? roleHome(sessionState.current.value?.active_role?.code))
  }

  return (
    <PageFrame
      title="Configuración"
      size="wide"
      headerWidth={CONTENT_WIDTH}
      loading={loading}
      eyebrow={<Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={goBack}><ArrowLeft aria-hidden="true" />Volver</Button>}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <Tabs value={pathname} onValueChange={go} className="mx-auto w-full" style={{ maxWidth: `${CONTENT_WIDTH}px` }}>
          <TabsList className="justify-start" aria-label="Configuración">
            {sidebarNavItems.map(({ href, title, icon: Icon }) => (
              <TabsTrigger key={href} value={href} aria-controls={undefined} className="flex-none gap-2 px-3">
                <Icon aria-hidden="true" />
                {title}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Card className="mx-auto w-full min-w-0 gap-12 px-(--card-spacing)" style={{ maxWidth: `${CONTENT_WIDTH}px` }}>
          {children}
        </Card>
      </div>
    </PageFrame>
  )
}
