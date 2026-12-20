"use client"

import { Info } from "lucide-react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Badge } from "@/components/ui/badge"

import type { StatusTone } from "@silabos/shared/lib/statusTone"

export type { StatusTone }

const variants = { neutral: "neutral", info: "info", warning: "warning", danger: "danger", success: "success" } as const

/**
 * Con `hint`, el chip lleva una «i» y explica el estado al pasar el cursor, al enfocarlo con el
 * teclado o al mantenerlo pulsado en el móvil. Dentro de una fila pulsable, el chip no la activa.
 */
export function StatusBadge({ label, tone, hint }: { label: string; tone: StatusTone; hint?: string }) {
  if (!hint) return <Badge variant={variants[tone]}>{label}</Badge>
  return (
    <IconTooltip label={hint}>
      <Badge variant={variants[tone]} asChild>
        <button type="button" className="cursor-help">
          {label}
          <Info aria-hidden="true" />
        </button>
      </Badge>
    </IconTooltip>
  )
}
