"use client"

import { CheckCheck } from "lucide-react"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from "react"
import { ApiError } from "@/api/client"
import { markAllNotificationsRead, markNotificationRead } from "@/api/notifications"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { CardArrow } from "@/components/domain/CardArrow"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TablePagination } from "@/components/domain/TablePagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useOpenNotification } from "@/composables/useOpenNotification"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { paths } from "@/lib/routes"
import { activateRow, cardTitleClass, clickableCardClass, highlightItemClass } from "@/lib/rowActivation"
import { failedQuery } from "@/lib/queryClient"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import { notificationKeys, notificationPageQuery, unreadCountQuery, type NotificationStatus } from "@/queries/notifications"

type Status = NotificationStatus

const formatDate = (value: string): string => formatDateDisplay(value, { dateStyle: "medium", timeStyle: "short" })

export default function NotificationsPage() {
  const router = useRouter()
  const { open, openingId } = useOpenNotification()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Status>("unread")
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const query = useQuery({ ...notificationPageQuery(status, page), placeholderData: keepPreviousData })
  const pendingCount = useQuery({ ...unreadCountQuery(), enabled: false }).data
  const result = query.data ?? null
  const loading = query.isFetching
  const unauthorized = query.error instanceof ApiError && query.error.status === 401
  const error = actionError ?? (failedQuery(query) && !unauthorized ? "No se pudieron cargar las notificaciones" : null)

  useEffect(() => {
    if (unauthorized) router.replace(paths.login)
  }, [router, unauthorized])

  const load = (next = 1, filter: Status = status): Promise<void> => {
    setActionError(null)
    if (next === page && filter === status) return query.refetch().then(() => undefined)
    setPage(next)
    setStatus(filter)
    return Promise.resolve()
  }

  const filterBy = (filter: Status): void => {
    void load(1, filter)
  }

  const mutate = async (operation: () => Promise<unknown>, next = 1): Promise<void> => {
    setPending(true)
    setActionError(null)
    try {
      await operation()
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all, refetchType: "none" })
      void queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() })
      await load(next)
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : "No se pudo actualizar la notificación")
    } finally {
      setPending(false)
    }
  }

  const read = (id: string): Promise<void> => mutate(() => markNotificationRead(id), result?.notifications.current_page ?? 1)
  const readAll = (): Promise<void> => mutate(() => markAllNotificationsRead())
  const firstLoad = !result && !error

  return (
    <PageFrame
      title="Notificaciones"
      size="standard"
      loading={firstLoad}
      actionsSkeleton={firstLoad && pendingCount ? ["w-61"] : []}
      tools={
        result?.unread_count ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => void readAll()}>
            {pending ? <Spinner /> : <CheckCheck aria-hidden="true" />}
            Marcar todas como leídas
          </Button>
        ) : null
      }
    >
      {firstLoad ? (
        <div data-skeleton="notification-filters" className="flex gap-2" aria-hidden="true">
          <Skeleton className="h-(--control-height) w-17" />
          <Skeleton className="h-(--control-height) w-23.5" />
        </div>
      ) : (
        <nav className="flex gap-2" aria-label="Filtrar notificaciones">
          <Button variant={status === "all" ? "default" : "outline"} disabled={pending} onClick={() => filterBy("all")}>
            Todas
          </Button>
          <Button variant={status === "unread" ? "default" : "outline"} disabled={pending} onClick={() => filterBy("unread")}>
            No leídas
          </Button>
        </nav>
      )}
      {error ? <LoadErrorState message={error} onRetry={() => void load()} /> : null}
      {loading && !result ? (
        <LoadingSkeleton variant="notifications" rows={Math.min(5, pendingCount ?? 5) || 1} />
      ) : result && result.notifications.data.length === 0 ? (
        <EmptyState data-tour="notifications-list" title={status === "unread" ? "No hay notificaciones sin leer en este periodo" : "No hay notificaciones en este periodo"} />
      ) : result ? (
        <RefreshingList busy={query.isPlaceholderData}>
          <Card data-tour="notifications-list">
            <CardContent>
              <ul className="flex flex-col divide-y" aria-label="Notificaciones">
                {result.notifications.data.map((notification) => {
                  const opens = notification.has_destination
                  const unread = notification.leido_en === null
                  return (
                    <li
                      key={notification.id}
                      className={cn("px-4 py-4", unread && "bg-muted/40", opens && `${clickableCardClass} ${highlightItemClass} outline-hidden focus-ring`)}
                      aria-busy={openingId === notification.id}
                      {...(opens
                        ? {
                            tabIndex: 0,
                            "aria-label": `Abrir: ${notification.titulo}`,
                            onClick: (event: MouseEvent<HTMLLIElement>) => {
                              if (openingId === null) activateRow(event.nativeEvent, () => void open(notification))
                            },
                            onKeyDown: (event: KeyboardEvent<HTMLLIElement>) => {
                              if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return
                              event.preventDefault()
                              if (openingId === null) void open(notification)
                            },
                          }
                        : {})}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className={cn("font-medium", opens && cardTitleClass)}>{notification.titulo}</h2>
                            {unread ? <Badge variant="secondary">Nueva</Badge> : null}
                          </div>
                          <p className="mt-1 text-sm">{withoutFinalPeriod(notification.mensaje)}</p>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {formatDate(notification.notificado_en)}
                            {notification.context ? ` · ${notification.context}` : null}
                          </p>
                        </div>
                        {unread || opens ? (
                          <div className="flex shrink-0 items-center gap-3 sm:self-center">
                            {unread ? (
                              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void read(notification.id)}>
                                Marcar leída
                              </Button>
                            ) : null}
                            {opens ? <CardArrow /> : null}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>
        </RefreshingList>
      ) : null}
      {result && result.notifications.last_page > 1 ? (
        <TablePagination meta={result.notifications} label="Paginación de notificaciones" onPageChange={(page) => void load(page)} />
      ) : null}
    </PageFrame>
  )
}
