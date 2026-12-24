import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { ListToolbarSkeleton, SelectionSkeleton } from "./ListToolbarSkeleton"
import { MallaSelectorSkeleton } from "./MallaSelectorSkeleton"
import { PaginationSkeleton } from "./PaginationSkeleton"
import { range } from "./range"

export type TableLoadingSkeletonProps = {
  rows?: number
  columns?: number
  malla?: boolean
  search?: boolean
  filters?: boolean | "mobile"
  selection?: boolean
  pagination?: boolean
  heading?: "section" | "group"
  actions?: number
  cellLines?: number | number[]
  badges?: number[]
  /** Columnas alineadas a la derecha: los montos. */
  numbers?: number[]
  /** Columnas centradas: cantidades y paralelos. */
  centered?: number[]
  cardLines?: number
  cardFields?: number
  "data-skeleton"?: string
}

const HEADINGS = {
  section: { box: "h-7", text: "h-5 w-48" },
  group: { box: "-mb-1 h-5", text: "h-4 w-44" },
} as const

export function TableLoadingSkeleton({
  rows = 5,
  columns = 6,
  malla = false,
  search = true,
  filters = false,
  selection = false,
  pagination = true,
  heading,
  actions = 0,
  cellLines = 1,
  badges = [],
  numbers = [],
  centered = [],
  cardLines = 1,
  cardFields = 0,
  "data-skeleton": marker,
}: TableLoadingSkeletonProps) {
  const columnCount = Math.max(2, columns)
  const dataColumns = columnCount - (actions > 0 ? 1 : 0)
  const actionsWidth = `calc(2.5rem + ${actions} * var(--control-height-sm) + ${Math.max(0, actions - 1)} * 0.25rem)`
  const gridColumns = `minmax(0, 2fr) repeat(${dataColumns - 1}, minmax(0, 1fr))${actions > 0 ? ` ${actionsWidth}` : ""}`
  const minimumWidth = `calc(var(--layout-skeleton-leading-column) + ${dataColumns - 1} * var(--layout-skeleton-column))`
  const linesFor = (column: number): number => Math.max(1, Array.isArray(cellLines) ? (cellLines[column - 1] ?? 1) : cellLines)
  const isActions = (column: number): boolean => actions > 0 && column === columnCount
  const isBadge = (column: number): boolean => badges.includes(column)
  const isCentered = (column: number): boolean => centered.includes(column)
  const isNumber = (column: number): boolean => numbers.includes(column)

  const title = heading ? (
    <div data-skeleton="table-heading" className={cn("flex items-center", HEADINGS[heading].box)}>
      <Skeleton className={HEADINGS[heading].text} />
    </div>
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-4" data-skeleton={marker}>
      {heading === "section" ? title : null}
      {malla ? <MallaSelectorSkeleton /> : null}
      {search ? (
        <ListToolbarSkeleton filters={filters} selection={selection} />
      ) : (
        <>
          <div data-skeleton="list-sort" className="flex flex-col gap-3 sm:hidden">
            <div className="flex h-5 items-center">
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="h-(--control-height) w-full" />
          </div>
          {selection ? <SelectionSkeleton /> : null}
        </>
      )}
      {heading === "group" ? title : null}

      <div className="min-w-0" data-skeleton="table-content">
        <div className="hidden overflow-hidden rounded-md bg-card shadow-surface ring-1 ring-surface-ring sm:block" data-skeleton="table-desktop">
          <div style={{ minWidth: minimumWidth }}>
            <div data-skeleton="table-head" className="grid h-10 items-stretch border-b bg-muted" style={{ gridTemplateColumns: gridColumns }}>
              {range(columnCount).map((column) => (
                <div key={column} className="flex min-w-0 items-center px-5">
                  <Skeleton className={cn("h-3.5", isActions(column) ? "mx-auto w-full" : isNumber(column) ? "ml-auto w-16" : isCentered(column) ? "mx-auto w-16" : "w-24 max-w-full")} />
                </div>
              ))}
            </div>
            {range(rows).map((row) => (
              <div key={row} data-skeleton="table-row" className={cn("grid items-stretch border-b last:border-b-0", row % 2 === 0 && "bg-muted")} style={{ gridTemplateColumns: gridColumns }}>
                {range(columnCount).map((column) => (
                  <div key={column} className="flex min-w-0 flex-col justify-center px-5 py-4">
                    <div className="flex h-6 items-center gap-1">
                      {isActions(column) ? (
                        range(actions).map((action) => <Skeleton key={action} data-skeleton="table-action" className="size-(--control-height-sm) shrink-0" />)
                      ) : isBadge(column) ? (
                        <Skeleton data-skeleton="table-badge" className="h-5 w-20 rounded-full" />
                      ) : isNumber(column) ? (
                        <Skeleton className="ml-auto h-4 w-10" />
                      ) : isCentered(column) ? (
                        <Skeleton className="mx-auto h-4 w-10" />
                      ) : (
                        <Skeleton className={cn("h-4", row % 2 === 0 ? "w-3/4" : "w-5/6")} />
                      )}
                    </div>
                    {isActions(column) || isBadge(column)
                      ? null
                      : range(linesFor(column) - 1).map((line) => (
                          <div key={line} className="flex h-5 items-center">
                            <Skeleton className="h-3 w-1/2" />
                          </div>
                        ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:hidden" data-skeleton="table-mobile">
          {range(rows).map((row) => (
            <div key={row} data-skeleton="table-card" className="flex min-w-0 flex-col gap-3 rounded-md bg-card p-4 shadow-surface ring-1 ring-surface-ring">
              <div className="flex min-w-0 flex-col">
                <div className="flex h-6 items-center">
                  <Skeleton className="h-4 w-3/4" />
                </div>
                {range(cardLines).map((line) => (
                  <div key={line} className="flex h-6 items-center gap-2">
                    <Skeleton className="h-3.5 w-1/2" />
                    {line === cardLines && badges.length > 0 ? <Skeleton className="h-5 w-16 rounded-full" /> : null}
                  </div>
                ))}
              </div>
              {range(cardFields).map((field) => (
                <div key={field} className="flex min-w-0 flex-col gap-1">
                  <div className="flex h-4 items-center">
                    <Skeleton className="h-3 w-16" />
                  </div>
                  <div className="flex h-6 items-center">
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              ))}
              {cardLines === 0 && badges.length > 0 ? <Skeleton className="h-5 w-16 rounded-full" /> : null}
            </div>
          ))}
        </div>
      </div>

      {pagination ? <PaginationSkeleton /> : null}
    </div>
  )
}
