import { AcademicLoadingSkeleton } from "@/components/domain/loading/AcademicLoadingSkeleton"
import { DocumentLoadingSkeleton, type DocumentLoadingVariant } from "@/components/domain/loading/DocumentLoadingSkeleton"
import { ListToolbarSkeleton } from "@/components/domain/loading/ListToolbarSkeleton"
import { PaginationSkeleton } from "@/components/domain/loading/PaginationSkeleton"
import { range } from "@/components/domain/loading/range"
import { SettingsLoadingSkeleton, type SettingsSection } from "@/components/domain/loading/SettingsLoadingSkeleton"
import { TableLoadingSkeleton, type TableLoadingSkeletonProps } from "@/components/domain/loading/TableLoadingSkeleton"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export type LoadingVariant = "table" | "academic-structure" | "notifications" | "cards" | "syllabus-cards" | "workspace" | "settings" | DocumentLoadingVariant

export type LoadingSkeletonProps = Omit<TableLoadingSkeletonProps, "data-skeleton"> & {
  variant?: LoadingVariant
  className?: string
  mode?: "curriculum" | "schedule" | "teachers"
  workspaceCount?: number
  settingsSection?: SettingsSection
}

function LoadingBody({ variant = "table", mode, workspaceCount = 3, settingsSection, ...table }: Omit<LoadingSkeletonProps, "className">) {
  const rows = table.rows ?? 5

  if (variant === "syllabus-cards") {
    return (
      <div className="flex min-w-0 flex-col gap-6">
        <ListToolbarSkeleton filters columns={false} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {range(rows).map((card) => (
            <Card key={card} className="min-w-0" data-skeleton="syllabus-card">
              <CardHeader>
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </CardHeader>
              <CardContent className="mt-auto flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="size-4" />
              </CardContent>
            </Card>
          ))}
        </div>
        <PaginationSkeleton />
      </div>
    )
  }

  if (variant === "settings") return <SettingsLoadingSkeleton section={settingsSection} rows={rows} />

  if (variant === "academic-structure") return <AcademicLoadingSkeleton mode={mode} rows={rows} />

  if (variant === "syllabus" || variant === "review" || variant === "documents") return <DocumentLoadingSkeleton variant={variant} />

  if (variant === "notifications") {
    return (
      <Card>
        <CardContent className="flex flex-col divide-y">
          {range(rows).map((notification) => (
            <div key={notification} data-skeleton="notification" className="flex flex-col gap-3 bg-muted/40 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex h-6 items-center gap-2">
                  <Skeleton className="h-4 w-56 max-w-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <div className="mt-1 flex h-5 items-center">
                  <Skeleton className="h-3.5 w-3/5" />
                </div>
                <div className="mt-2 flex h-4 items-center">
                  <Skeleton className="h-3 w-48 max-w-full" />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3 sm:self-center">
                <Skeleton className="h-(--control-height-sm) w-24.5" />
                <Skeleton className="ml-auto size-4" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  if (variant === "workspace") {
    return (
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 p-4 sm:p-6">
        <Skeleton className="h-7 w-72 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {range(Math.max(1, workspaceCount)).map((card) => (
            <Card key={card} className="h-full min-w-0">
              <CardHeader>
                <div className="flex h-5.5 items-center">
                  <Skeleton className="h-4 w-1/2" />
                </div>
                <div className="flex h-6 items-center">
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </CardHeader>
              <CardFooter className="mt-auto">
                <Skeleton className="h-(--control-height) w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (variant === "cards") {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {range(rows).map((card) => (
          <Card key={card} className="min-w-0" data-skeleton="period-card">
            <CardHeader>
              <div className="flex h-5.5 items-center">
                <Skeleton className="h-4 w-1/2" />
              </div>
              <div className="flex h-5 items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="size-4" />
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    )
  }

  return <TableLoadingSkeleton {...table} />
}

export function LoadingSkeleton({ className, ...props }: LoadingSkeletonProps) {
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-6", className)} aria-busy="true">
      <span className="sr-only">Cargando contenido…</span>
      <div aria-hidden="true" className="contents">
        <LoadingBody {...props} />
      </div>
    </div>
  )
}
