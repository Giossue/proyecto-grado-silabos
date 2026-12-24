import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { range } from "./range"

export function SupportDocumentsLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="gap-0 px-(--card-spacing) py-2" data-skeleton="support-documents" aria-busy="true">
      <span className="sr-only">Cargando contenido…</span>
      <div className="divide-y" aria-hidden="true">
        {range(rows).map((row) => (
          <div key={row} data-skeleton="support-document" className="grid gap-3 py-5 md:grid-cols-[minmax(14rem,20rem)_1fr] md:gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex h-5.5 items-center">
                <Skeleton className="h-4 w-44 max-w-full" />
              </div>
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <Skeleton className="h-15 w-full rounded-lg" />
              <div className="flex flex-wrap gap-2">
                {["w-18", "w-28", "w-28", "w-26"].map((width, button) => (
                  <Skeleton key={button} className={`h-(--control-height-sm) ${width}`} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function SupportDocumentTypesSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="gap-0 px-(--card-spacing) py-2" data-skeleton="support-document-types" aria-busy="true">
      <span className="sr-only">Cargando contenido…</span>
      <div className="divide-y" aria-hidden="true">
        {range(rows).map((row) => (
          <div key={row} className="flex flex-wrap items-start justify-between gap-3 py-5">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex h-5.5 items-center">
                <Skeleton className="h-4 w-44 max-w-full" />
              </div>
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-72 max-w-full" />
              </div>
              <div className="mt-1 flex h-5 items-center">
                <Skeleton className="h-3.5 w-60 max-w-full" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-(--control-height-sm) w-21" />
              <Skeleton className="h-(--control-height-sm) w-38" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
