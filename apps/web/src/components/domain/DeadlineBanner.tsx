import { CalendarClock } from "lucide-react"
import type { Ref } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import type { DashboardDeadline } from "@/api/dashboard"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { cn } from "@/lib/utils"

export type Audience = "docente" | "coordinador" | "bibliotecario" | "administrador"

type Notice = { headline: string; detail: string | null }

const tasks: Record<Audience, { task: string; upcoming: string; until: (due: string) => string }> = {
  docente: { task: "enviar sus sílabos a revisión", upcoming: "La elaboración de sus sílabos inicia", until: (due) => `Podrá enviarlos a revisión hasta el ${due}` },
  coordinador: { task: "recibir y revisar los sílabos de su carrera", upcoming: "La elaboración de los sílabos inicia", until: (due) => `Los docentes podrán enviarlos hasta el ${due}` },
  bibliotecario: { task: "revisar y firmar los sílabos", upcoming: "La elaboración de los sílabos inicia", until: (due) => `Deben quedar revisados y firmados hasta el ${due}` },
  administrador: { task: "que los docentes envíen sus sílabos", upcoming: "La elaboración de los sílabos inicia", until: (due) => `Los docentes podrán enviarlos hasta el ${due}` },
}

const formatDate = (value: string): string => formatDateDisplay(value, { dateStyle: "long", timeZone: "UTC" })

const overdueNotice: Record<Audience, (due: string) => { headline: string; detail: string }> = {
  docente: (due) => ({ headline: "Venció el plazo para enviar sus sílabos a revisión", detail: `Fecha límite: ${due}. Solicite una prórroga a Administración` }),
  coordinador: (due) => ({ headline: "Venció el plazo de entrega de los sílabos", detail: `Fecha límite: ${due}. Solo puede revisar los sílabos enviados` }),
  bibliotecario: (due) => ({ headline: "Venció el plazo de entrega de los sílabos", detail: `Fecha límite: ${due}. Solo puede revisar los sílabos enviados` }),
  administrador: (due) => ({ headline: "Venció el plazo de entrega de los sílabos", detail: `Fecha límite: ${due}` }),
}

const pausedNotice = (audience: Audience): Notice => {
  if (audience === "docente") return { headline: "El proceso de sílabos está en pausa", detail: "Podrá continuar con sus sílabos cuando se reanude" }
  if (audience === "administrador") return { headline: "El proceso de sílabos está en pausa", detail: "Puede reanudarlo desde Periodos académicos" }

  return { headline: "El proceso de sílabos está en pausa", detail: "Administración pausó el proceso de sílabos. Las revisiones se retoman cuando lo reanude" }
}

const closedNotice: Record<Audience, string> = {
  docente: "Sus sílabos quedan solo para consulta",
  coordinador: "Los sílabos de la carrera quedan solo para consulta",
  bibliotecario: "Los sílabos quedan solo para consulta",
  administrador: "Puede reabrirlo con una prórroga o abrir uno nuevo",
}

export const noticeFor = (deadline: DashboardDeadline, audience: Audience): Notice => {
  const { state, days_until_start: toStart, days_until_due: toDue } = deadline
  const { task, upcoming, until } = tasks[audience]
  const due = formatDate(deadline.due_at)
  if (state === "paused") return pausedNotice(audience)
  if (state === "closed") return { headline: "El proceso de sílabos finalizó", detail: audience === "administrador" && deadline.classes_ended ? "Puede abrir uno nuevo" : closedNotice[audience] }
  if (state === "done") return { headline: "No tiene sílabos pendientes de entregar", detail: `Plazo máximo: ${due}` }
  if (state === "overdue") return overdueNotice[audience](due)
  if (state === "upcoming") {
    const when = toStart === 0 ? "hoy" : toStart === 1 ? "mañana" : `en ${toStart} días`
    return { headline: `${upcoming} ${when}`, detail: until(due) }
  }
  if (toDue === 0) return { headline: `Hoy es el último día para ${task}`, detail: null }
  return { headline: `${toDue === 1 ? "Queda 1 día" : `Quedan ${toDue} días`} para ${task}`, detail: `Plazo máximo: ${due}` }
}

const noProcessDetail: Record<Audience, string> = {
  docente: "Sus sílabos estarán disponibles cuando Administración lo abra",
  coordinador: "Los sílabos de su carrera estarán disponibles cuando Administración lo abra",
  bibliotecario: "Los sílabos por revisar estarán disponibles cuando Administración lo abra",
  administrador: "Puede abrir uno desde Periodos académicos",
}

export const noProcessNotice = (audience: Audience): Notice => ({ headline: "No hay un proceso de sílabos abierto", detail: noProcessDetail[audience] })

export function DeadlineBanner({ deadline, audience, ...props }: { deadline: DashboardDeadline; audience: Audience; flashing?: boolean; ref?: Ref<HTMLDivElement>; "data-tour"?: string }) {
  return <NoticeStrip notice={noticeFor(deadline, audience)} overdue={deadline.state === "overdue"} {...props} />
}

export function NoticeStrip({ notice, overdue = false, flashing = false, ...props }: { notice: Notice; overdue?: boolean; flashing?: boolean; ref?: Ref<HTMLDivElement>; "data-tour"?: string }) {
  return (
    <div {...props} role="status" className={cn("flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2.5 text-center text-sm sm:px-6", flashing && "notice-flash", overdue ? "border-destructive/30 bg-destructive/10 text-destructive-text" : "border-notice-border bg-notice text-notice-foreground")}>
      <span className="font-medium text-balance">
        <CalendarClock className={cn("mr-3 inline size-4 align-text-bottom", overdue ? "text-destructive-text" : "text-warning-soft-foreground")} aria-hidden="true" />
        {notice.headline}
      </span>
      {notice.detail ? <span className={cn("text-balance", !overdue && "text-notice-foreground/80")}>{notice.detail}</span> : null}
    </div>
  )
}

export function NoticeStripSkeleton() {
  return (
    <div data-notice-skeleton aria-hidden="true" className="flex items-center justify-center border-b border-notice-border bg-notice px-4 py-2.5 sm:px-6">
      <Skeleton className="h-5 w-full max-w-md bg-notice-foreground/15" />
    </div>
  )
}
