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
      <Card data-settings-section="assistant" className="gap-0 divide-y py-0">
        {[1, 3, 1, 7, 3].map((controls, row) => (
          <div key={row} data-skeleton="settings-assistant-row" className="grid gap-4 p-(--card-spacing) lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 lg:py-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4.5 w-40" />
              <Skeleton className="h-3.5 w-56 max-w-full" />
            </div>
            {row === 0 ? (
              <SwitchSkeleton width="w-64" />
            ) : row < 3 ? (
              <div className={cn("grid gap-4", row === 1 && "md:grid-cols-3")}>
                {range(controls).map((control) => (
                  <Skeleton key={control} className={cn("h-(--control-height)", row === 2 && "max-w-md")} />
                ))}
              </div>
            ) : (
              <div className="divide-y rounded-lg border px-4">
                {range(controls).map((part) => (
                  <div key={part} className="flex h-11.5 items-center justify-between">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="size-4" />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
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
