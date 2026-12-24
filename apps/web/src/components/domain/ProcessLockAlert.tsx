"use client"

import { Lock, type LucideIcon } from "lucide-react"
import Link from "next/link"
import type { LockDetail } from "@/api/locks"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { paths } from "@/lib/routes"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import { useSession } from "@/state/session"

type ProcessLockAlertProps = {
  lock?: LockDetail | null
  title?: string
  message?: string
  hideAction?: boolean
  icon?: LucideIcon
  banner?: boolean
  bar?: boolean
}

const BOX_COLORS = "border-primary/20 bg-accent text-accent-foreground dark:border-primary/40 dark:bg-primary/20"

export function ProcessLockAlert({ lock, title, message, hideAction, icon, banner, bar }: ProcessLockAlertProps) {
  const isAdministrator = useSession().session?.active_role?.code === "administrador"
  const Icon = icon ?? Lock
  const headline = title ?? "Edición bloqueada"
  const unlock = lock?.scope === "convocation" ? "Reanude el proceso para editar" : "Pause el proceso para editar"
  const summary = message ? withoutFinalPeriod(message) : isAdministrator ? unlock : "Podrá editar cuando Administración reanude el proceso de sílabos"

  const reason = ((): string | null => {
    if (message || !lock) return null
    if (lock.scope === "process") {
      return "La plantilla está en uso en los sílabos de los docentes. Pause el proceso para editarla; al reanudar, los sílabos enviados o aprobados con otro formulario u otro formato vuelven a borrador"
    }

    return "Administración pausó el proceso. La malla se puede cambiar al reanudarlo; los sílabos enviados o aprobados que afecte vuelven a borrador y conservan su contenido"
  })()

  const linkClassName = banner ? "h-auto p-0 text-sm" : "h-auto p-0"
  const reasonPopover = reason ? (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="link" size="sm" className={linkClassName}>
          Ver motivo
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 text-sm">
        {reason}
      </PopoverContent>
    </Popover>
  ) : null

  const action = !hideAction && isAdministrator ? (
    <Button asChild size="sm" variant="link" className={linkClassName}>
      <Link href={paths.admin.convocations}>Ir a Periodos académicos</Link>
    </Button>
  ) : null

  if (banner) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-y border-info/30 bg-info-soft px-4 py-2.5 text-sm text-info-soft-foreground sm:px-6"
      >
        <Icon className="size-4 shrink-0 text-info" aria-hidden="true" />
        <span className="font-medium">{headline}</span>
        <span className="text-info-soft-foreground/80">{summary}</span>
        {reasonPopover}
        {action}
      </div>
    )
  }

  if (bar) {
    return (
      <Alert role="status" className={cn(BOX_COLORS, "flex flex-wrap items-center gap-x-3 gap-y-1 [&>svg]:translate-y-0")}>
        <Icon className="text-primary" aria-hidden="true" />
        <AlertTitle>{headline}</AlertTitle>
        <span className="text-accent-foreground/80">{summary}</span>
        {reasonPopover}
        {action}
      </Alert>
    )
  }

  return (
    <Alert className={cn("w-fit max-w-full", BOX_COLORS)}>
      <Icon className="text-primary" aria-hidden="true" />
      <AlertTitle>{headline}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2 text-accent-foreground/80">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{summary}</span>
          {reasonPopover}
        </span>
        {action}
      </AlertDescription>
    </Alert>
  )
}
