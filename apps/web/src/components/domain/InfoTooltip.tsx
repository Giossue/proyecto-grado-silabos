"use client"

import { Info } from "lucide-react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"

export function InfoTooltip({ text }: { text: string }) {
  return (
    <IconTooltip label={text}>
      <Button type="button" variant="ghost" size="icon-sm" className="size-6 text-muted-foreground" aria-label={text}>
        <Info aria-hidden="true" />
      </Button>
    </IconTooltip>
  )
}
