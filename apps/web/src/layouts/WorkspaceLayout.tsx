"use client"

import { useMemo, useState, type ReactNode } from "react"
import { AppSidebarHeader } from "@/components/AppSidebarHeader"
import { LogoutConfirmDialog } from "@/components/LogoutConfirmDialog"
import { SessionExpiryDialog } from "@/components/SessionExpiryDialog"
import { PurgeConfirmDialog } from "@/components/PurgeConfirmDialog"
import { SidebarProvider } from "@ueb-development/ui-core/components/sidebar"
import { PageTitleContext } from "@/composables/usePageBreadcrumbs"

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [pageTitle, setPageTitle] = useState("")
  const pageTitleState = useMemo(() => ({ title: pageTitle, setTitle: setPageTitle }), [pageTitle])

  return (
    <PageTitleContext.Provider value={pageTitleState}>
      <SidebarProvider className="flex-col bg-background">
        <AppSidebarHeader sidebar={false} />
        <main id="contenido" tabIndex={-1} className="flex flex-1 flex-col p-4 outline-hidden md:p-6 max-sm:pb-(--safe-footer-inset)">
          {children}
        </main>
      </SidebarProvider>
      <LogoutConfirmDialog />
      <SessionExpiryDialog />
      <PurgeConfirmDialog />
    </PageTitleContext.Provider>
  )
}
