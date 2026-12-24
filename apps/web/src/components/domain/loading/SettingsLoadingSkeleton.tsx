import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

export type SettingsSection = "profile" | "system" | "email"

type SettingsLoadingSkeletonProps = {
  section?: SettingsSection
  rows?: number
}

const CARD = "flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 shadow-xs"

function ContentSkeleton({ children, "data-skeleton": name }: { children: ReactNode; "data-skeleton"?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-6" data-skeleton={name}>
      {children}
    </div>
  )
}

const TitleSkeleton = ({ width }: { width: string }) => (
  <div className="flex h-6 items-center">
    <Skeleton className={cn("h-4 max-w-full", width)} />
  </div>
)

const SwitchSkeleton = ({ width, "data-skeleton": name }: { width: string; "data-skeleton"?: string }) => (
  <div className="flex h-6 items-center gap-3" data-skeleton={name}>
    <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
    <Skeleton className={cn("h-4 max-w-full", width)} />
  </div>
)

export function SettingsLoadingSkeleton({ section = "profile", rows = 4 }: SettingsLoadingSkeletonProps) {
  if (section === "system") {
    return (
      <div className="flex min-w-0 flex-col gap-4" data-settings-section="system">
        <div data-skeleton="settings-accordion-item" className={CARD}>
          <TitleSkeleton width="w-28" />
          <ContentSkeleton data-skeleton="settings-accordion-content">
            <SwitchSkeleton width="w-64" />
            <div className="flex min-w-0 flex-col gap-3">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-(--control-height) w-32" />
            </div>
          </ContentSkeleton>
        </div>
        <div data-skeleton="settings-accordion-item" className={CARD}>
          <TitleSkeleton width="w-44" />
          <ContentSkeleton data-skeleton="settings-accordion-content">
            <div data-skeleton="settings-assistant-flow" className="flex min-w-0 flex-col justify-between gap-12 rounded-xl border bg-background p-5">
              {[3, 3, 4].map((nodes, row) => (
                <div key={row} className="flex justify-between gap-4">
                  {range(nodes).map((item) => (
                    <Skeleton key={item} className={cn("max-w-60 flex-1 rounded-xl", row === 2 ? "h-30" : "h-17")} />
                  ))}
                </div>
              ))}
            </div>
          </ContentSkeleton>
        </div>
      </div>
    )
  }

  if (section === "email") {
    return (
      <div className={CARD} data-settings-section="email">
        <TitleSkeleton width="w-28" />
        <ContentSkeleton>
          {range(rows).map((row) => (
            <SwitchSkeleton key={row} data-skeleton="settings-email-option" width="w-44" />
          ))}
        </ContentSkeleton>
      </div>
    )
  }

  return (
    <div className={CARD} data-settings-section={section}>
      <TitleSkeleton width="w-36" />
      <ContentSkeleton>
        {range(2).map((field) => (
          <div key={field} className="flex min-w-0 flex-col gap-2" data-skeleton="settings-field">
            <Skeleton className="h-3.5 w-36 max-w-full" />
            <Skeleton className="h-(--control-height) w-full" />
          </div>
        ))}
      </ContentSkeleton>
    </div>
  )
}
