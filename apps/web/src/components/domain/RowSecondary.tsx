import type { ReactNode } from "react"

/**
 * Segunda línea gris de una celda (código, docente, etapa) en una fila pulsable. Es un bloque en línea para que el subrayado de la fila
 * no la alcance: la fila subraya el texto principal, y esta línea solo toma el color de enlace.
 */
export function RowSecondary({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <span className="inline-block text-sm text-muted-foreground">{children}</span>
    </div>
  )
}
