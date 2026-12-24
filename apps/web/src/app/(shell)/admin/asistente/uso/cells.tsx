import { TableCell } from "@/components/ui/table"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { formatCount } from "@/lib/numberDisplay"
import { decimalsFor, formatIn } from "../gasto/spendingDisplay"

export const NoValue = () => <span className="text-muted-foreground">—</span>

export const shortDate = (date: string): string => formatDateDisplay(date, { dateStyle: "medium" })

export const costDecimalsOf = (rows: ReadonlyArray<{ cost_usd: number | null }>) => decimalsFor(rows.map(({ cost_usd }) => cost_usd))

export function CountCell({ value, hidden = false }: { value: number; hidden?: boolean }) {
  return (
    <TableCell className="text-center tabular-nums" data-card-hide={hidden ? "true" : undefined}>
      {value === 0 ? <NoValue /> : formatCount(value)}
    </TableCell>
  )
}

export function MoneyCell({ usd, decimals }: { usd: number | null; decimals: ReturnType<typeof decimalsFor> }) {
  return <TableCell className="text-right whitespace-nowrap tabular-nums">{usd === null ? <NoValue /> : formatIn(usd, decimals)}</TableCell>
}
