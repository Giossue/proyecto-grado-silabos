"use client"

import { useQuery } from "@tanstack/react-query"
import { CircleCheck } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"
import { CardArrow } from "@/components/domain/CardArrow"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { NO_SORT } from "@/composables/useServerSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { parallelLabel } from "@/lib/parallelLabel"
import { queryErrorMessage } from "@/lib/queryClient"
import { cardTitleClass, clickableCardClass, highlightItemClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import { setupRoutes } from "@/lib/setupRoutes"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import { dashboardSummaryQuery } from "@/queries/dashboard"
import { libraryReviewsQuery } from "@/queries/library"
import { coordinationQueueQuery } from "@/queries/reviews"
import { teacherSyllabiQuery } from "@/queries/teacher"
import { useDeadline } from "@/state/deadline"
import { useSession } from "@/state/session"
import { useSetupChecklist } from "@/state/setupChecklist"
import { visibleStatusLabel, visibleStatusResponsible, visibleStatusTone } from "@silabos/shared/lib/syllabusVisibleStatus"

const SHOWN = 4

type Item = { key: string; title: string; detail?: string; badge?: ReactNode; href: string }
type Group = { label: string; items: Item[]; more?: { label: string; href: string } }

const count = (total: number, one: string, many: string): string => `${total} ${total === 1 ? one : many}`

function PendingItem({ item }: { item: Item }) {
  return (
    <li>
      <Link href={item.href} className={cn("flex items-center gap-3 rounded-md px-2 py-2.5 outline-hidden focus-ring", clickableCardClass, highlightItemClass)}>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span className={cn("font-medium", cardTitleClass)}>{item.title}</span>
          {item.detail ? <span className="text-sm text-muted-foreground">{item.detail}</span> : null}
          {item.badge}
        </span>
        <CardArrow />
      </Link>
    </li>
  )
}

function PendingCard({ groups, loading, error, onRetry }: { groups: Group[]; loading: boolean; error?: string | null; onRetry?: () => void }) {
  const shown = groups.filter((group) => group.items.length > 0)
  return (
    <section aria-labelledby="home-pending" data-tour="home-pending" className="flex min-w-0 flex-col gap-3">
      <h2 id="home-pending" className="text-lg font-semibold">
        Pendientes
      </h2>
      <div className="flex flex-col gap-4 rounded-xl bg-card p-3 text-card-foreground shadow-surface ring-1 ring-surface-ring">
        {loading ? (
          <div data-skeleton="home-pending" aria-hidden="true" className="flex flex-col gap-1">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex flex-col gap-2 px-2 py-2.5">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3.5 w-28 max-w-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-start gap-3 p-2">
            <p className="text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <p className="flex items-center gap-2 px-2 py-3 text-muted-foreground">
            <CircleCheck className="size-5 shrink-0 text-primary-readable" aria-hidden="true" />
            Sin pendientes
          </p>
        ) : (
          shown.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <h3 className="px-2 text-sm font-medium text-muted-foreground">{group.label}</h3>
              <ul className="flex flex-col">
                {group.items.map((item) => (
                  <PendingItem key={item.key} item={item} />
                ))}
              </ul>
              {group.more ? (
                <Button asChild variant="link" className="h-auto self-start px-2">
                  <Link href={group.more.href}>{group.more.label}</Link>
                </Button>
              ) : null}
            </div>
          ))
        )}
      </div>
    </section>
  )
}

function useSetupGroup(role: "administrador" | "coordinador", label: string): { group: Group; settled: boolean } {
  const { steps, start, settled } = useSetupChecklist()
  const items: Item[] = steps
    .filter((step) => !step.done && setupRoutes[role]?.[step.key])
    .map((step) => ({ key: step.key, title: withoutFinalPeriod(step.label), detail: withoutFinalPeriod(step.hint), href: setupRoutes[role]![step.key]! }))
  if (start && !start.done && start.action) items.push({ key: start.key, title: withoutFinalPeriod(start.label), href: paths.admin.convocations })
  return { group: { label, items }, settled }
}

function TeacherPending() {
  const query = useQuery(teacherSyllabiQuery(1, { q: "", state: "all" }))
  const mine = (query.data?.syllabi.data ?? []).filter(
    (syllabus) => visibleStatusResponsible(syllabus.estado_visible) === "docente" && ["disponible", "en_pausa"].includes(syllabus.proceso_disponibilidad ?? "disponible"),
  )
  const items = mine.slice(0, SHOWN).map((syllabus) => ({
    key: syllabus.id,
    title: syllabus.subject,
    detail: parallelLabel(syllabus),
    badge: <StatusBadge label={visibleStatusLabel(syllabus.estado_visible)} tone={visibleStatusTone(syllabus.estado_visible)} />,
    href: paths.teacher.syllabus(syllabus.id),
  }))
  const more = mine.length > SHOWN ? { label: "Ver todos mis sílabos", href: paths.teacher.syllabi } : undefined
  return <PendingCard groups={[{ label: "Sílabos por elaborar, corregir o firmar", items, more }]} loading={query.isPending} error={queryErrorMessage(query, "No se pudieron cargar sus pendientes")} onRetry={() => void query.refetch()} />
}

function CoordinationPending() {
  const query = useQuery(coordinationQueueQuery(1, ""))
  const setup = useSetupGroup("coordinador", "Configuración de la carrera")
  const { deadline, pending } = useDeadline()
  const queue = deadline?.state === "closed" ? undefined : query.data?.syllabi
  const items = (queue?.data ?? []).slice(0, SHOWN).map((review) => ({
    key: review.revision_id,
    title: review.subject,
    detail: [review.teachers.join(", "), review.submitted_at ? `Enviado el ${formatDateDisplay(review.submitted_at, { dateStyle: "medium" })}` : ""].filter(Boolean).join(" · "),
    href: paths.coordination.review(review.revision_id),
  }))
  const total = queue?.total ?? 0
  const more = total > SHOWN ? { label: `Ver los ${total} sílabos por revisar`, href: paths.coordination.reviews } : undefined
  return (
    <PendingCard
      groups={[{ label: "Sílabos por revisar", items, more }, setup.group]}
      loading={query.isPending || pending || !setup.settled}
      error={queryErrorMessage(query, "No se pudieron cargar sus pendientes")}
      onRetry={() => void query.refetch()}
    />
  )
}

function LibraryPending() {
  const query = useQuery(libraryReviewsQuery(1, { q: "", state: "pendiente", faculty: "all", ...NO_SORT }))
  const reviews = query.data?.reviews
  const items = (reviews?.data ?? []).slice(0, SHOWN).map((review) => ({ key: review.revision_id, title: review.subject, detail: review.career, href: paths.library.review(review.revision_id) }))
  const total = reviews?.total ?? 0
  const more = total > SHOWN ? { label: `Ver las ${total} revisiones pendientes`, href: `${paths.library.reviews}?state=pendiente` } : undefined
  return <PendingCard groups={[{ label: "Bibliografía por verificar", items, more }]} loading={query.isPending} error={queryErrorMessage(query, "No se pudieron cargar sus pendientes")} onRetry={() => void query.refetch()} />
}

function AdminPending() {
  const query = useQuery(dashboardSummaryQuery())
  const setup = useSetupGroup("administrador", "Requisitos del proceso de sílabos")
  const { deadline } = useDeadline()
  const running = deadline !== null && deadline.state !== "closed"
  const items = (query.data?.metrics ?? [])
    .filter((metric) => running && ["with_teacher", "in_review"].includes(metric.key) && metric.value > 0)
    .map((metric) => ({ key: metric.key, title: metric.label, detail: `${count(metric.value, "sílabo", "sílabos")} · ${metric.hint}`, href: paths.admin.convocations }))
  return (
    <PendingCard
      groups={[setup.group, { label: "Avance del proceso", items }]}
      loading={query.isPending || !setup.settled}
      error={queryErrorMessage(query, "No se pudieron cargar sus pendientes")}
      onRetry={() => void query.refetch()}
    />
  )
}

export function HomePending() {
  const role = useSession().session?.active_role?.code
  if (role === "docente") return <TeacherPending />
  if (role === "coordinador") return <CoordinationPending />
  if (role === "bibliotecario") return <LibraryPending />
  if (role === "administrador") return <AdminPending />
  return null
}
