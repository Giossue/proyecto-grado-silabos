import type { ReactNode } from "react"
import type { AssistantBalance, AssistantSpendingSummary } from "@/api/assistantUsage"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { DISPLAY_LOCALE, formatDateDisplay } from "@/lib/dateDisplay"
import { counted, formatCount, formatMoney } from "@/lib/numberDisplay"
import { formatSpent } from "./spendingDisplay"

const YEAR = 365
const SOON = 7
const percent = new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 0 })

export function Tile({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-1 px-(--card-spacing)" data-spending-tile="">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="text-2xl font-semibold">{value}</div>
      <p className="text-sm text-muted-foreground">{children}</p>
    </Card>
  )
}

export function comparison({ range, from, totals, previous_usd }: AssistantSpendingSummary): string {
  if (range === "todo") return `Desde el ${formatDateDisplay(from, { dateStyle: "medium" })}`
  if (previous_usd === null) return `Nada en los ${range} días anteriores`
  const change = Math.round(((totals.cost_usd - previous_usd) / previous_usd) * 100)
  return change === 0 ? `Igual que en los ${range} días anteriores` : `${percent.format(Math.abs(change))} % ${change > 0 ? "más" : "menos"} que en los ${range} días anteriores`
}

function lasting(days: number | null): string {
  if (days === null) return "Todavía no hay gasto para calcular cuánto alcanza"
  if (days > YEAR) return "A este ritmo alcanza para más de un año"
  return `A este ritmo alcanza para ${counted(days, "día", "días")}${days <= SOON ? ": conviene recargar" : ""}`
}

export function QuestionsTile({ summary: { totals } }: { summary: AssistantSpendingSummary }) {
  return (
    <Tile label="Preguntas al asistente" value={formatCount(totals.questions)}>
      {totals.question_usd === null ? "Nadie preguntó en estos días" : `${formatSpent(totals.question_usd)} cada una, en ${counted(totals.chats, "chat", "chats")}`}
    </Tile>
  )
}

export function DocumentsTile({ summary: { uses } }: { summary: AssistantSpendingSummary }) {
  const documents = uses.find(({ use }) => use === "documento")
  return (
    <Tile label="Documentos leídos" value={formatCount(documents?.times ?? 0)}>
      {documents ? `${formatSpent(documents.average_usd ?? 0)} cada uno` : "Ninguno en estos días"}
    </Tile>
  )
}

export function SpendingTiles({ summary, balance }: { summary: AssistantSpendingSummary; balance: AssistantBalance | null | undefined }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-tour="spending-tiles">
      <Tile label="Gasto" value={formatSpent(summary.totals.cost_usd)}>
        {comparison(summary)}
      </Tile>
      <Tile label={balance ? `Saldo en ${balance.provider}` : "Saldo"} value={balance === undefined ? <Skeleton className="my-1 h-6 w-24" /> : balance === null ? "—" : formatMoney(balance.amount, balance.currency)}>
        {balance === undefined ? "Consultando…" : balance === null ? "La IA elegida no lo informa ahora" : lasting(balance.days)}
      </Tile>
      <QuestionsTile summary={summary} />
      <DocumentsTile summary={summary} />
    </div>
  )
}
