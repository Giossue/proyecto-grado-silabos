import type { ReactNode } from "react"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EmptyBox } from "@/components/ui/empty-box"
import { withoutFinalPeriodText } from "@/components/ui/plain-text"

type EmptyMessageProps = {
  title: ReactNode
  description?: ReactNode
  /** En lugar de la caja, solo si no se trata de una lista vacía. */
  media?: ReactNode
  compact?: boolean
  children?: ReactNode
}

/** Lo único que se dibuja donde no hay datos: `EmptyState` lo pone en su tarjeta y `TableEmpty`, dentro de la tabla. */
export function EmptyMessage({ title, description, media, compact = false, children }: EmptyMessageProps) {
  return (
    <Empty className="gap-4 rounded-none border-0 p-6 md:p-10">
      <EmptyHeader className="gap-1.5">
        <EmptyMedia className="mb-3">{media ?? <EmptyBox className={compact ? "w-32" : undefined} />}</EmptyMedia>
        <EmptyTitle className="text-base tracking-normal">{withoutFinalPeriodText(title)}</EmptyTitle>
        {description ? <EmptyDescription>{withoutFinalPeriodText(description)}</EmptyDescription> : null}
      </EmptyHeader>
      {children}
    </Empty>
  )
}
