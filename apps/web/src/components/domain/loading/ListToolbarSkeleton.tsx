import { Skeleton } from "@/components/ui/skeleton"
import { searchWidthClass } from "@/lib/searchWidth"
import { cn } from "@/lib/utils"

export type ListToolbarSkeletonProps = {
  filters?: boolean | "mobile"
  selection?: boolean
  columns?: boolean
}

export function SelectionSkeleton() {
  return <Skeleton data-skeleton="list-selection" className="h-(--control-height) w-full sm:w-34" />
}

export function ListToolbarSkeleton({ filters = false, selection = false, columns = true }: ListToolbarSkeletonProps) {
  return (
    <div data-skeleton="list-toolbar" className="flex w-full flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
      <div className={searchWidthClass}>
        <Skeleton className="h-(--control-height) w-full" />
      </div>
      {filters ? <Skeleton data-skeleton="list-filters" className={cn("h-(--control-height) w-full", filters === "mobile" ? "sm:hidden" : "sm:w-23")} /> : null}
      {selection ? <SelectionSkeleton /> : null}
      {columns ? <Skeleton data-skeleton="list-columns" className="hidden h-(--control-height) w-full sm:block lg:ml-auto lg:w-36.5" /> : null}
    </div>
  )
}
