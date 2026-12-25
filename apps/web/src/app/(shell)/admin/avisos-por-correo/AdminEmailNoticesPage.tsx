"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useState } from "react"
import { updateSystemSettings, type SystemSettings } from "@/api/systemSettings"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/lib/toast"
import { queryErrorMessage } from "@/lib/queryClient"
import { NO_FAILURE, settingsFailure } from "@/lib/settingsFailure"
import { configurationKeys, systemSettingsQuery } from "@/queries/configuration"

type NotificationsForm = { emails: boolean; digest_time: string }

const notificationsFrom = ({ notifications }: SystemSettings): NotificationsForm => ({
  emails: notifications.emails.value ?? true,
  digest_time: notifications.digest_time.value ?? "08:00",
})

const NOTIFICATIONS_DELAY_MS = 600

export default function AdminEmailNoticesPage() {
  const queryClient = useQueryClient()
  const query = useQuery(systemSettingsQuery())
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const loadError = queryErrorMessage(query, "No se pudieron cargar los avisos por correo")
  const [failure, setFailure] = useState(NO_FAILURE)
  const [notifications, setNotifications] = useState<NotificationsForm>({ emails: true, digest_time: "08:00" })

  if (query.data && query.data !== settings) {
    setSettings(query.data)
    setNotifications(notificationsFrom(query.data))
  }

  const load = (): void => {
    void query.refetch()
  }

  const saveNotifications = useEffectEvent(async (): Promise<void> => {
    setFailure(NO_FAILURE)
    try {
      queryClient.setQueryData(configurationKeys.systemSettings(), await updateSystemSettings("notificaciones", { ...notifications }))
      toast.success("Ajustes guardados")
    } catch (reason) {
      setFailure(settingsFailure(reason))
    }
  })
  const { emails, digest_time: digestTime } = notifications
  const savedNotifications = settings ? notificationsFrom(settings) : notifications
  const notificationsChanged = emails !== savedNotifications.emails || digestTime !== savedNotifications.digest_time
  useEffect(() => {
    if (!notificationsChanged || !/^\d{2}:\d{2}$/.test(digestTime)) return
    const timer = window.setTimeout(() => void saveNotifications(), NOTIFICATIONS_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [notificationsChanged, digestTime, emails])

  return (
    <PageFrame title="Avisos por correo" size="standard">
      {loadError ? (
        <LoadErrorState message={loadError} onRetry={load} />
      ) : !settings ? (
        <LoadingSkeleton variant="settings" settingsSection="notices" />
      ) : (
        <>
          {failure.message ? <FeedbackAlert message={failure.message} /> : null}
          <Card data-tour="email-notices">
            <CardContent className="flex flex-col gap-6">
              <Field>
                <Field orientation="horizontal" className="items-center">
                  <Switch id="settings-emails" checked={notifications.emails} onCheckedChange={(emails) => setNotifications((previous) => ({ ...previous, emails }))} />
                  <FieldLabel htmlFor="settings-emails">Enviar el resumen diario por correo</FieldLabel>
                </Field>
                <FieldDescription>Un correo de lunes a viernes a cada persona con notificaciones nuevas sin leer o sílabos pendientes. Se aplica a todos los usuarios</FieldDescription>
              </Field>
              <Field className="max-w-48" data-invalid={Boolean(failure.fields.digest_time)}>
                <FieldLabel htmlFor="settings-digest-time" required>
                  Hora del resumen
                </FieldLabel>
                <Input
                  id="settings-digest-time"
                  value={notifications.digest_time}
                  onChange={(event) => setNotifications((previous) => ({ ...previous, digest_time: event.target.value }))}
                  type="time"
                  aria-required="true"
                />
                {failure.fields.digest_time ? <FieldError errors={[failure.fields.digest_time]} /> : null}
              </Field>
            </CardContent>
          </Card>
        </>
      )}
    </PageFrame>
  )
}
