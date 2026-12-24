import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { range } from "./range"

export type DocumentLoadingVariant = "syllabus" | "review" | "documents"

const SYLLABUS_STEPS = ["basis-1/2", "basis-1/2 @max-lg:hidden", "basis-1/2 @max-2xl:hidden", "basis-1/2 @max-[52rem]:hidden", "basis-1/2"]
const SYLLABUS_FIELDS = ["w-40", "w-full", "w-40", "w-full"]

export function DocumentLoadingSkeleton({ variant }: { variant: DocumentLoadingVariant }) {
  if (variant === "syllabus") {
    return (
      <>
        <Skeleton data-skeleton="syllabus-picker" className="h-(--control-height) w-full sm:hidden" />
        <div data-skeleton="syllabus-card" className="flex min-w-0 flex-col divide-y rounded-md bg-card text-card-foreground shadow-surface ring-1 ring-surface-ring">
          <div data-skeleton="syllabus-steps" className="@container flex w-full items-start gap-2 px-4 pt-4 pb-3 max-sm:hidden">
            <span className="size-(--control-height-sm) shrink-0" />
            <div className="flex min-w-0 flex-1">
              {SYLLABUS_STEPS.map((width, step) => (
                <div key={step} data-skeleton="syllabus-step" className={cn("relative flex min-w-0 flex-col items-center gap-2 px-2 py-1", width)}>
                  {step > 0 ? <span className="absolute top-5 right-[calc(50%+1rem)] left-[calc(-50%+1rem)] h-px bg-input" /> : null}
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex h-10 w-full flex-col items-center gap-2 py-1">
                    <Skeleton className="h-3 w-28 max-w-full" />
                    <Skeleton className="h-3 w-20 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
            <Skeleton className="mt-1 size-(--control-height-sm) shrink-0" />
          </div>

          <section data-skeleton="syllabus-section" className="flex min-w-0 flex-col gap-6 px-6 py-6">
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
        </div>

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
