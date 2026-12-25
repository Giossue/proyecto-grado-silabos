import Link from "next/link"
import type { ReactNode } from "react"
import { EmptyState } from "@/components/domain/EmptyState"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { rowLinkClass } from "@/lib/rowActivation"
import { decimalsFor, formatIn } from "./spendingDisplay"

export type SpendingBar = { key: string; name: string; usd: number; color: string; note?: string; href?: string | null }

type SpendingBarsProps = { title: string; bars: SpendingBar[]; action?: ReactNode; empty: string; footer?: ReactNode; swatches?: boolean; "data-tour"?: string }

export function SpendingBars({ title, bars, action, empty, footer, swatches = false, "data-tour": tour }: SpendingBarsProps) {
  const largest = Math.max(0, ...bars.map(({ usd }) => usd))
  const decimals = decimalsFor(bars.map(({ usd }) => usd))
  return (
    <Card data-tour={tour}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {bars.length === 0 ? <EmptyState bare title={empty} /> : null}
        <ol className="flex flex-col gap-4" aria-label={title}>
          {bars.map(({ key, name, usd, color, note, href }) => (
            <li key={key} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <span className="flex min-w-0 items-center gap-2">
                  {swatches ? <span aria-hidden="true" className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: color }} /> : null}
                  {href ? (
                    <Link href={href} className={rowLinkClass}>
                      {name}
                    </Link>
                  ) : (
                    <span className="min-w-0 break-words">{name}</span>
                  )}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatIn(usd, decimals)}</span>
              </div>
              <span aria-hidden="true" className="h-2.5 min-w-1 rounded-r-sm" style={{ width: `${largest === 0 ? 0 : (usd / largest) * 100}%`, backgroundColor: color }} />
              {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
            </li>
          ))}
        </ol>
        {footer ? <p className="mt-auto text-sm text-muted-foreground">{footer}</p> : null}
      </CardContent>
    </Card>
  )
}
