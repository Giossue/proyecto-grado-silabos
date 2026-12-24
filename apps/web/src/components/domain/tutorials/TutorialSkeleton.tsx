import { Skeleton } from "@/components/ui/skeleton"

export function TutorialSkeleton() {
  return (
    <div data-skeleton="tutorial" className="flex flex-col gap-3">
      <Skeleton className="h-20 w-full sm:h-(--control-height) sm:w-96" />
      <div className="@container rounded-lg border bg-card">
      <div className="grid gap-x-6 gap-y-4 p-4 sm:p-6 @3xl:grid-cols-[minmax(0,max(34rem,calc((100dvh-11rem)*1.6)))_minmax(17rem,1fr)] @3xl:grid-rows-[auto_1fr]">
        <div className="flex flex-col gap-2 @3xl:col-start-2 @3xl:row-start-1">
          <Skeleton className="h-6 w-48 max-w-full" />
          <Skeleton className="h-4 w-full" />
        </div>
        <div className="flex flex-col gap-3 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
          <Skeleton className="aspect-9/10 w-full rounded-lg @xl:aspect-16/10" />
          <div className="flex gap-3">
            <Skeleton className="h-(--control-height) w-32" />
            <Skeleton className="h-(--control-height) w-32" />
          </div>
        </div>
        <div className="flex flex-col gap-1 @3xl:col-start-2 @3xl:row-start-2">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-2 py-2.5">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  )
}
