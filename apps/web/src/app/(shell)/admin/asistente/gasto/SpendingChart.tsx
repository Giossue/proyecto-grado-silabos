"use client"

import { useMemo } from "react"
import { Bar, BarChart, BarStack, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip } from "@ueb-development/ui-core/components/chart"
import type { AssistantSpendingSummary } from "@/api/assistantUsage"
import { EmptyState } from "@/components/domain/EmptyState"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DISPLAY_LOCALE, formatDateDisplay } from "@/lib/dateDisplay"
import { colorOf, formatIn, inChartOrder, inUnit, moneyUnitFor } from "./spendingDisplay"

type SpendingChartProps = Pick<AssistantSpendingSummary, "unit" | "uses" | "series">

const TICK = { fill: "var(--muted-foreground)" }

const totalOf = (uses: Record<string, number>): number => Object.values(uses).reduce((sum, usd) => sum + usd, 0)

export function SpendingChart({ unit, uses, series }: SpendingChartProps) {
  const shown = inChartOrder(uses)
  const largest = Math.max(0, ...series.map((point) => totalOf(point.uses)))
  const money = moneyUnitFor(largest)
  const data = useMemo(() => series.map((point) => ({ date: point.date, ...Object.fromEntries(Object.entries(point.uses).map(([use, usd]) => [use, inUnit(usd, money)])) })), [series, money])
  const config = useMemo(() => Object.fromEntries(shown.map(({ use, name }) => [use, { label: name, color: colorOf(use) }])), [shown])
  const tick = (date: string): string => formatDateDisplay(date, unit === "month" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" })
  const named = (date: string): string => formatDateDisplay(date, unit === "month" ? { month: "long", year: "numeric" } : { weekday: "long", day: "numeric", month: "long" })

  return (
    <Card data-tour="spending-chart">
      <CardHeader>
        <CardTitle>{unit === "month" ? "Gasto por mes" : "Gasto por día"}</CardTitle>
        <p className="text-sm text-muted-foreground">{money === "dolares" ? "En dólares" : "En centavos de dólar"}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {shown.length === 0 ? (
          <EmptyState bare title="No hay gasto en estos días" className="flex min-h-64 items-center justify-center" />
        ) : (
          <>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Usos">
              {shown.map(({ use, name }) => (
                <li key={use} className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: colorOf(use) }} />
                  {name}
                </li>
              ))}
            </ul>
            <ChartContainer config={config} className="aspect-auto h-64 w-full" aria-hidden="true">
              <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="20%" accessibilityLayer={false}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={tick} tick={TICK} />
                <YAxis width="auto" tickLine={false} axisLine={false} tickCount={4} tickFormatter={(value: number) => value.toLocaleString(DISPLAY_LOCALE)} tick={TICK} />
                <ChartTooltip
                  cursor={{ fill: "var(--accent)" }}
                  isAnimationActive={false}
                  content={({ active, label }) => {
                    const point = active ? series.find(({ date }) => date === label) : undefined
                    if (point === undefined) return null
                    return (
                      <div className="grid min-w-52 gap-1.5 rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-menu">
                        <p className="font-medium first-letter:uppercase">{named(point.date)}</p>
                        {shown.map(({ use, name }) => (
                          <p key={use} className="flex items-center gap-2">
                            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: colorOf(use) }} />
                            <span className="text-muted-foreground">{name}</span>
                            <span className="ml-auto pl-4 tabular-nums">{formatIn(point.uses[use] ?? 0, money)}</span>
                          </p>
                        ))}
                        <p className="flex border-t pt-1.5 font-medium">
                          Total<span className="ml-auto tabular-nums">{formatIn(totalOf(point.uses), money)}</span>
                        </p>
                      </div>
                    )
                  }}
                />
                <BarStack radius={[4, 4, 0, 0]}>
                  {shown.map(({ use }) => (
                    <Bar key={use} dataKey={use} fill={colorOf(use)} stroke="var(--card)" strokeWidth={2} maxBarSize={28} isAnimationActive={false} />
                  ))}
                </BarStack>
              </BarChart>
            </ChartContainer>
            <ul className="sr-only" aria-label={unit === "month" ? "Gasto de cada mes" : "Gasto de cada día"}>
              {series
                .filter((point) => totalOf(point.uses) > 0)
                .map((point) => (
                  <li key={point.date}>
                    {named(point.date)}: {formatIn(totalOf(point.uses), money)} ({shown.filter(({ use }) => (point.uses[use] ?? 0) > 0).map(({ use, name }) => `${name}, ${formatIn(point.uses[use]!, money)}`).join("; ")})
                  </li>
                ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
