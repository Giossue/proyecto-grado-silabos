import { range } from "@/components/domain/loading/range"
import { TableLoadingSkeleton } from "@/components/domain/loading/TableLoadingSkeleton"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

const BarsSkeleton = () => (
  <Card>
    <CardHeader>
      <Skeleton className="h-5 w-36" />
    </CardHeader>
    <CardContent className="flex flex-col gap-4">
      {range(4).map((row) => (
        <div key={row} className="flex flex-col gap-2">
          <div className="flex justify-between gap-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-2.5" style={{ width: `${100 - row * 18}%` }} />
        </div>
      ))}
    </CardContent>
  </Card>
)

export function SpendingSkeleton({ detail = true }: { detail?: boolean }) {
  return (
    <div className="flex flex-col gap-4" data-skeleton="spending" aria-busy="true">
      <span className="sr-only">Cargando contenido…</span>
      <div className="flex flex-col gap-4" aria-hidden="true">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {range(4).map((tile) => (
            <Card key={tile} className="gap-2 px-(--card-spacing)">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-32" />
              <Skeleton className="h-4 w-44 max-w-full" />
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-40" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-72 w-full" />
          </CardContent>
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <BarsSkeleton />
          <BarsSkeleton />
        </div>
        {detail ? <TableLoadingSkeleton search={false} columns={5} rows={3} centered={[2, 3]} numbers={[4, 5]} cardFields={2} /> : null}
      </div>
    </div>
  )
}
