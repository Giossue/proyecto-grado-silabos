"use client"

import { useMemo, useState, type ReactNode } from "react"
import { AppContent } from "@/components/AppContent"
import { AppShell } from "@/components/AppShell"
import { AppSidebar } from "@/components/AppSidebar"
import { AccessibilityToolbar } from "@/components/AccessibilityToolbar"
import { AppSidebarHeader, CONTENT_LINE } from "@/components/AppSidebarHeader"
import { LogoutConfirmDialog } from "@/components/LogoutConfirmDialog"
import { SessionExpiryDialog } from "@/components/SessionExpiryDialog"
import { PurgeConfirmDialog } from "@/components/PurgeConfirmDialog"
import { AssistantDock } from "@/components/domain/ai/AssistantWindow"
import { RoleDeadlineBanner } from "@/components/domain/RoleDeadlineBanner"
import { ScrollArea } from "@/components/ui/scroll-area"
import { BreadcrumbsContext, PageTitleContext } from "@/composables/usePageBreadcrumbs"
import { useWideScreen } from "@/hooks/use-wide-screen"
import { useSignal } from "@/lib/signal"
import { curriculumEditorState } from "@/state/curriculumEditor"
import { sidebarHidden } from "@/state/sidebarHidden"
import { templateEditorState } from "@/state/templateEditor"
import type { BreadcrumbItem } from "@/types"

const publishBannerHeight = (banner: HTMLDivElement | null) => {
  if (!banner) return
  const root = document.documentElement
  const observer = new ResizeObserver(() => root.style.setProperty("--app-banner-height", `${banner.offsetHeight}px`))
  observer.observe(banner)
  return () => {
    observer.disconnect()
    root.style.removeProperty("--app-banner-height")
  }
}

export function AppSidebarLayout({ breadcrumbs = [], children }: { breadcrumbs?: BreadcrumbItem[]; children: ReactNode }) {
  const [pageTitle, setPageTitle] = useState("")
  const pageTitleState = useMemo(() => ({ title: pageTitle, setTitle: setPageTitle }), [pageTitle])
  const pageHidesSidebar = useSignal(sidebarHidden) > 0
  const documentOpen = useSignal(templateEditorState.documentOpen)
  const wide = useWideScreen()
  const curriculumEditorOpen = useSignal(curriculumEditorState.open)
  const sidebarVisible = !curriculumEditorOpen && !documentOpen && !pageHidesSidebar
  const [assistantDock, setAssistantDock] = useState<HTMLDivElement | null>(null)

  return (
    <BreadcrumbsContext.Provider value={breadcrumbs}>
      <PageTitleContext.Provider value={pageTitleState}>
        <AssistantDock.Provider value={assistantDock}>
          <AppShell variant="sidebar" className="h-dvh min-h-0 flex-col max-sm:h-auto max-sm:min-h-dvh">
            {!documentOpen ? <AppSidebarHeader breadcrumbs={breadcrumbs} pageTitle={pageTitle} sidebar={sidebarVisible} /> : null}
            <div className="flex min-h-0 w-full flex-1">
              {sidebarVisible ? <AppSidebar /> : null}
              <AppContent variant="sidebar" className={documentOpen ? "min-h-0 overflow-clip" : `${CONTENT_LINE} min-h-0 overflow-clip max-sm:overflow-visible max-sm:pb-[env(safe-area-inset-bottom)]`}>
                {!documentOpen ? (
                  <div ref={publishBannerHeight} className="sticky top-0 z-20 shrink-0 max-sm:top-(--app-header-height)">
                    <RoleDeadlineBanner />
                  </div>
                ) : null}
                <div data-app-body className="contents xl:flex xl:min-h-0 xl:flex-1">
                  <ScrollArea data-app-scroll className="min-h-0 flex-1 xl:min-w-0">
                    {children}
                  </ScrollArea>
                  <div ref={setAssistantDock} data-assistant-dock className="contents" />
                </div>
              </AppContent>
            </div>
          </AppShell>
          {!documentOpen && wide ? <AccessibilityToolbar floating /> : null}
        </AssistantDock.Provider>
        <LogoutConfirmDialog />
        <SessionExpiryDialog />
        <PurgeConfirmDialog />
      </PageTitleContext.Provider>
    </BreadcrumbsContext.Provider>
  )
}
