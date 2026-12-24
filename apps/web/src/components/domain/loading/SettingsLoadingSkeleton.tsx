import type { ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

export type SettingsSection = "profile" | "notices" | "email" | "assistant"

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
  if (section === "notices") {
    return (
      <Card data-settings-section="notices">
        <CardContent className="flex flex-col gap-6">
          <div className="flex min-w-0 flex-col gap-3">
            <SwitchSkeleton width="w-64" />
            <Skeleton className="h-3.5 w-120 max-w-full" />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-(--control-height) w-48" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (section === "assistant") {
    return (
      <Card data-settings-section="assistant">
        <CardContent>
          <div data-skeleton="settings-assistant-flow" className="flex min-w-0 flex-col justify-between gap-12 rounded-xl border bg-background p-5">
            {[3, 3, 4].map((nodes, row) => (
              <div key={row} className="flex justify-between gap-4">
                {range(nodes).map((item) => (
                  <Skeleton key={item} className={cn("max-w-60 flex-1 rounded-xl", row === 2 ? "h-30" : "h-17")} />
                ))}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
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
