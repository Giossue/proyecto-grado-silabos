import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

export type SettingsSection = "profile" | "system" | "email"

type SettingsLoadingSkeletonProps = {
  section?: SettingsSection
  rows?: number
}

type HeadingSkeletonProps = {
  titleWidth: string
  descriptionWidth: string
  accordion?: boolean
  "data-skeleton"?: string
}

function HeadingSkeleton({ titleWidth, descriptionWidth, accordion = false, "data-skeleton": name }: HeadingSkeletonProps) {
  return (
    <div className="flex items-start justify-between gap-4 border border-transparent py-2.5" data-skeleton={name}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Skeleton className="size-4 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex h-6 items-center">
            <Skeleton className={cn("h-4 max-w-full", titleWidth)} />
          </div>
          <div className="flex h-5 items-center">
            <Skeleton className={cn("h-4 max-w-full", descriptionWidth)} />
          </div>
        </div>
      </div>
      {accordion ? <Skeleton className="size-4.5 shrink-0" /> : null}
    </div>
  )
}

function ContentSkeleton({ children, "data-skeleton": name }: { children: ReactNode; "data-skeleton"?: string }) {
  return (
    <div className="pb-2.5" data-skeleton={name}>
      <div className="flex min-w-0 flex-col gap-6 px-1 pt-2 pb-2">{children}</div>
    </div>
  )
}

const SaveSkeleton = () => <Skeleton className="h-(--control-height) w-25" data-skeleton="settings-save" />

export function SettingsLoadingSkeleton({ section = "profile", rows = 4 }: SettingsLoadingSkeletonProps) {
  if (section === "system") {
    return (
      <div className="-mt-2 flex min-w-0 flex-col" data-settings-section="system">
        {range(2).map((item) => (
          <div key={item} data-skeleton="settings-accordion-item" className="border-b last:border-b-0">
            <HeadingSkeleton accordion titleWidth={item === 2 ? "w-44" : "w-28"} descriptionWidth={item === 2 ? "w-72" : "w-96"} />
            {item === 1 ? (
              <ContentSkeleton data-skeleton="settings-accordion-content">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-5 w-9 rounded-full" />
                  <Skeleton className="h-4 w-40 max-w-full" />
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-(--control-height) w-32" />
                </div>
                <SaveSkeleton />
              </ContentSkeleton>
            ) : null}
          </div>
        ))}
      </div>
    )
  }

  if (section === "email") {
    return (
      <div className="-mt-2 flex min-w-0 flex-col" data-settings-section="email">
        <HeadingSkeleton accordion titleWidth="w-36" descriptionWidth="w-80" />
        <ContentSkeleton>
          {range(rows).map((row) => (
            <div key={row} data-skeleton="settings-email-option" className="flex min-w-0 items-start gap-3">
              <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-32 max-w-full" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ))}
          <SaveSkeleton />
        </ContentSkeleton>
      </div>
    )
  }

  return (
    <div className="-mt-2 flex min-w-0 flex-col" data-settings-section={section}>
      <HeadingSkeleton data-skeleton="settings-profile-header" titleWidth="w-32" descriptionWidth="w-52" />
      <ContentSkeleton>
        {range(2).map((field) => (
          <div key={field} className="flex min-w-0 flex-col gap-2" data-skeleton="settings-field">
            <Skeleton className="h-3.5 w-36 max-w-full" />
            <Skeleton className="h-(--control-height) w-full" />
          </div>
        ))}

        <div className="flex min-w-0 flex-col gap-1" data-skeleton="settings-identity-help">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3 sm:hidden" />
        </div>
      </ContentSkeleton>
    </div>
  )
}
