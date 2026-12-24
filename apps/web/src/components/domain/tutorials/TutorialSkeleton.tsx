import { Skeleton } from "@/components/ui/skeleton"
import { TUTORIAL_GRID } from "./tutorialGrid"

export function TutorialSkeleton() {
  return (
    <div data-skeleton="tutorial" className="@container">
      <div className={TUTORIAL_GRID}>
        <div className="flex flex-col gap-3">
          <Skeleton className="aspect-9/10 w-full rounded-lg @xl:aspect-16/10" />
          <div className="flex gap-2">
            <Skeleton className="h-(--control-height) w-28" />
            <Skeleton className="h-(--control-height) w-32" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-2 py-2.5">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
