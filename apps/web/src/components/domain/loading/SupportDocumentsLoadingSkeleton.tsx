import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

const TitleSkeleton = ({ className }: { className?: string }) => (
  <div className={cn("flex min-w-0 flex-col gap-1", className)}>
    <div className="flex h-5.5 items-center">
      <Skeleton className="h-4 w-44 max-w-full" />
    </div>
    <div className="flex h-10 flex-col justify-around">
      <Skeleton className="h-3.5 w-72 max-w-full" />
      <Skeleton className="h-3.5 w-40 max-w-full" />
    </div>
  </div>
)

const ListSkeleton = ({ name, children }: { name: string; children: ReactNode }) => (
  <Card className="gap-0 px-(--card-spacing) py-2" data-skeleton={name} aria-busy="true">
    <span className="sr-only">Cargando contenido…</span>
    <div className="@container divide-y" aria-hidden="true">
      {children}
    </div>
  </Card>
)

export function SupportDocumentsLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ListSkeleton name="support-documents">
      {range(rows).map((row) => (
        <div key={row} data-skeleton="support-document" className="grid gap-3 py-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:gap-6">
          <TitleSkeleton className="@2xl:pt-1.5" />
          <Skeleton className="h-20 w-full rounded-lg @2xl:h-14.5" />
        </div>
      ))}
    </ListSkeleton>
  )
}

export function SupportDocumentTypesSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ListSkeleton name="support-document-types">
      {range(rows).map((row) => (
        <div key={row} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] @2xl:gap-x-6">
          <TitleSkeleton />
          <div className="col-span-2 row-start-2 flex h-5 items-center @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1">
            <Skeleton className="h-3.5 w-48 max-w-full" />
          </div>
          <Skeleton className="col-start-2 row-start-1 size-(--control-height-sm) self-start @2xl:col-start-3 @2xl:self-center" />
        </div>
      ))}
    </ListSkeleton>
  )
}
