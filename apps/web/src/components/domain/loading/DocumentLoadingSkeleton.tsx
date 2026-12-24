import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

export type DocumentLoadingVariant = "syllabus" | "review" | "documents"

const SYLLABUS_TABS = ["w-52", "w-64", "w-60", "w-64", "w-64", "w-64", "w-64", "w-64", "w-64", "w-56"]
const SYLLABUS_FIELDS = ["w-40", "w-full", "w-40", "w-full"]

export function DocumentLoadingSkeleton({ variant }: { variant: DocumentLoadingVariant }) {
  if (variant === "syllabus") {
    return (
      <>
        <Skeleton data-skeleton="syllabus-picker" className="h-(--control-height) w-full sm:hidden" />
        <div data-skeleton="syllabus-tabs" className="flex w-full flex-wrap gap-0.5 rounded-lg bg-muted p-[3px] max-sm:hidden">
          {SYLLABUS_TABS.map((width, tab) => (
            <div key={tab} className={cn("flex h-(--control-height-sm) max-w-full items-center", tab > 0 && "px-3", width)}>
              <Skeleton className={cn("w-full", tab === 0 ? "h-full" : "h-4")} />
            </div>
          ))}
        </div>

        <section data-skeleton="syllabus-section" className="flex min-w-0 flex-col gap-6 rounded-md bg-card px-6 py-6 text-card-foreground shadow-surface ring-1 ring-surface-ring">
          <div className="flex h-7 items-center">
            <Skeleton className="h-5 w-60 max-w-full" />
          </div>
          <div className="flex min-w-0 flex-col divide-y">
            {SYLLABUS_FIELDS.map((width, field) => (
              <div key={field} data-skeleton="syllabus-field" className="flex min-w-0 flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex h-6 items-center">
                  <Skeleton className="h-4 w-52 max-w-full" />
                </div>
                <Skeleton className={cn("h-(--control-height)", width)} />
              </div>
            ))}
          </div>
        </section>

        <div data-skeleton="syllabus-nav" className="flex items-center justify-end">
          <Skeleton className="h-(--control-height) w-28" />
        </div>
      </>
    )
  }

  if (variant === "review") {
    return (
      <div data-skeleton="library-bibliography" className="flex min-w-0 flex-col gap-6">
        {range(2).map((section) => (
          <div key={section} data-skeleton="review-section" className="flex min-w-0 flex-col gap-2">
            <div className="flex h-6 items-center">
              <Skeleton className="h-4 w-40 max-w-full" />
            </div>
            <div className="overflow-hidden rounded-md bg-card shadow-surface ring-1 ring-surface-ring">
              {range(3).map((row) => (
                <div key={row} className="grid grid-cols-4 gap-10 border-b px-5 py-4 last:border-b-0">
                  {range(4).map((column) => (
                    <div key={column} className="flex h-6 items-center">
                      <Skeleton className="h-4 w-full" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div data-skeleton="document-status" className="flex h-5 items-center">
      <Skeleton className="h-4 w-44 max-w-full" />
    </div>
  )
}
