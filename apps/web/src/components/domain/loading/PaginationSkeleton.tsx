import { Skeleton } from "@/components/ui/skeleton"

export function PaginationSkeleton() {
  return (
    <div data-skeleton="table-pagination" className="-mt-2 flex items-center justify-between gap-3">
      <Skeleton className="h-4 w-12" />
      <div className="flex h-7.5 items-center gap-4">
        <Skeleton className="size-4 sm:w-20" />
        <Skeleton className="h-4 w-24 sm:hidden" />
        <Skeleton className="hidden size-7.5 sm:block" />
        <Skeleton className="size-4 sm:w-22" />
      </div>
    </div>
  )
}
