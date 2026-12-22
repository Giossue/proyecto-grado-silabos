import type { ReactNode } from "react"
import { SETTINGS_THIRD_CARD, SETTINGS_WHOLE_ROW } from "@/components/domain/SettingsAccordionSection"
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
  "data-skeleton"?: string
}

const CARD = "flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 shadow-xs"

function HeadingSkeleton({ titleWidth, descriptionWidth, "data-skeleton": name }: HeadingSkeletonProps) {
  return (
    <div className="flex flex-col gap-1" data-skeleton={name}>
      <div className="flex h-6 items-center">
        <Skeleton className={cn("h-4 max-w-full", titleWidth)} />
      </div>
      <div className="flex h-5 items-center">
        <Skeleton className={cn("h-4 max-w-full", descriptionWidth)} />
      </div>
    </div>
  )
}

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

const SwitchSkeleton = ({ width }: { width: string }) => (
  <div className="flex items-center gap-3">
    <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
    <Skeleton className={cn("h-4 max-w-full", width)} />
  </div>
)

const FieldSkeleton = ({ label, control }: { label: string; control: string }) => (
  <div className="flex min-w-0 flex-col gap-3">
    <Skeleton className={cn("h-3.5 max-w-full", label)} />
    <Skeleton className={cn("h-(--control-height) max-w-full", control)} />
  </div>
)

const SaveSkeleton = () => <Skeleton className="h-(--control-height) w-25" data-skeleton="settings-save" />

export function SettingsLoadingSkeleton({ section = "profile", rows = 4 }: SettingsLoadingSkeletonProps) {
  if (section === "system") {
    return (
      <div className="contents" data-settings-section="system">
        <div data-skeleton="settings-accordion-item" className={cn(CARD, SETTINGS_THIRD_CARD)}>
          <TitleSkeleton width="w-32" />
          <ContentSkeleton data-skeleton="settings-accordion-content">
            <SwitchSkeleton width="w-56" />
            <FieldSkeleton label="w-36" control="w-full" />
          </ContentSkeleton>
        </div>
        <div data-skeleton="settings-accordion-item" className={cn(CARD, SETTINGS_WHOLE_ROW)}>
          <TitleSkeleton width="w-48" />
          <ContentSkeleton data-skeleton="settings-accordion-content">
            <SwitchSkeleton width="w-64" />
            <div className="grid min-w-0 gap-6 @3xl:grid-cols-2 @3xl:gap-8">
              <FieldSkeleton label="w-64" control="w-44" />
              <FieldSkeleton label="w-40" control="w-72" />
            </div>
            <div className="grid min-w-0 gap-6 @3xl:grid-cols-2 @3xl:gap-x-8">
              {range(4).map((part) => (
                <div key={part} className="flex min-w-0 flex-col gap-3">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-60 w-full" />
                </div>
              ))}
            </div>
            <SaveSkeleton />
          </ContentSkeleton>
        </div>
      </div>
    )
  }

  if (section === "email") {
    return (
      <div className={cn(CARD, SETTINGS_THIRD_CARD)} data-settings-section="email">
        <HeadingSkeleton titleWidth="w-36" descriptionWidth="w-80" />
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
    <div className={CARD} data-settings-section={section}>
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
