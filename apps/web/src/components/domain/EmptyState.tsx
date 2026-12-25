import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { EmptyMessage } from "@/components/ui/empty-message"
import { cn } from "@/lib/utils"

type EmptyStateProps = {
  title: string
  description?: string
  /** Solo cuando no se trata de una lista vacía; sin él sale la caja. */
  icon?: LucideIcon
  /** Otro dibujo del mismo estilo en lugar de la caja. */
  media?: ReactNode
  className?: string
  children?: ReactNode
  /** Without the card behind it, for places that already are a surface (a popover). */
  bare?: boolean
  "data-tour"?: string
}

export function EmptyState({ title, description, icon: Icon, media, className, children, bare = false, "data-tour": tour }: EmptyStateProps) {
  const Surface = bare ? "div" : Card

  return (
    <Surface data-tour={tour} className={cn(!bare && "py-0", className)}>
      <EmptyMessage title={title} description={description} compact={bare} media={Icon ? <Icon className="size-6 text-muted-foreground" aria-hidden="true" /> : media}>
        {children}
      </EmptyMessage>
    </Surface>
  )
}
