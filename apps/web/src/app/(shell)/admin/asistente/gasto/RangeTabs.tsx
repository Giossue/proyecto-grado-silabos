import { spendingRangeFrom, SPENDING_RANGES, type SpendingRange } from "@silabos/shared/schemas/assistantUsage"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

const LABELS: Record<SpendingRange, string> = { "7": "7 días", "30": "30 días", "90": "90 días", todo: "Todo" }

export function RangeTabs({ value, onChange }: { value: SpendingRange; onChange: (range: SpendingRange) => void }) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(spendingRangeFrom(next))} data-tour="spending-range">
      <TabsList className="justify-start" aria-label="Días">
        {SPENDING_RANGES.map((option) => (
          <TabsTrigger key={option} value={option} className="px-2 sm:px-3">
            {LABELS[option]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
