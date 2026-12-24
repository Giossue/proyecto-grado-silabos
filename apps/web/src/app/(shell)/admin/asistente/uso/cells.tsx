import { TableCell } from "@/components/ui/table"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { formatCount } from "@/lib/numberDisplay"
import { formatIn, moneyUnitFor, type MoneyUnit } from "../gasto/spendingDisplay"

export const NoValue = () => <span className="text-muted-foreground">—</span>

export const shortDate = (date: string): string => formatDateDisplay(date, { dateStyle: "medium" })

export const unitOf = (rows: ReadonlyArray<{ cost_usd: number | null }>): MoneyUnit => moneyUnitFor(Math.max(0, ...rows.map(({ cost_usd }) => cost_usd ?? 0)))

export function CountCell({ value, hidden = false }: { value: number; hidden?: boolean }) {
  return (
    <TableCell className="text-right tabular-nums" data-card-hide={hidden ? "true" : undefined}>
      {value === 0 ? <NoValue /> : formatCount(value)}
    </TableCell>
  )
}

export function MoneyCell({ usd, unit }: { usd: number | null; unit: MoneyUnit }) {
  return <TableCell className="text-right whitespace-nowrap tabular-nums">{usd === null ? <NoValue /> : formatIn(usd, unit)}</TableCell>
}
