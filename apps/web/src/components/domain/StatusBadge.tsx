"use client"

import { Info } from "lucide-react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"

import type { StatusTone } from "@silabos/shared/lib/statusTone"

export type { StatusTone }

const variants = { neutral: "neutral", info: "info", warning: "warning", danger: "danger", success: "success" } as const

/**
 * Con `hint`, el chip lleva una «i» y explica el estado al pasar el cursor, al enfocarlo con el
 * teclado o al mantenerlo pulsado en el móvil. Dentro de una fila pulsable, el chip no la activa.
 */
export function StatusBadge({ label, tone, hint, busy = false }: { label: string; tone: StatusTone; hint?: string; busy?: boolean }) {
  const turning = busy ? <Spinner aria-hidden="true" /> : null
  if (!hint) return <Badge variant={variants[tone]}>{turning}{label}</Badge>
  return (
    <IconTooltip label={hint}>
      <Badge variant={variants[tone]} asChild>
        <button type="button" className="cursor-help">
          {turning}
          {label}
          <Info aria-hidden="true" />
        </button>
      </Badge>
    </IconTooltip>
  )
}
