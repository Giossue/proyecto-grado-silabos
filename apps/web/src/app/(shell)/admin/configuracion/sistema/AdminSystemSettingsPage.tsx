"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useState } from "react"
import { assistantInstructionsFrom } from "@silabos/shared/lib/assistantInstructions"
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { trustedSitesFrom } from "@silabos/shared/schemas/operations"
import { updateSystemSettings, type SystemSettings } from "@/api/systemSettings"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SettingsAccordionSection } from "@/components/domain/SettingsAccordionSection"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/lib/toast"
import { queryErrorMessage } from "@/lib/queryClient"
import { configurationKeys, systemSettingsQuery } from "@/queries/configuration"
import type { TeacherAssistantForm } from "./AssistantNodeForm"
import { NO_FAILURE, settingsFailure } from "./settingsFailure"
import { TeacherAssistantSettings } from "./TeacherAssistantSettings"

type NotificationsForm = { emails: boolean; digest_time: string }

const notificationsFrom = ({ notifications }: SystemSettings): NotificationsForm => ({
  emails: notifications.emails.value ?? true,
  digest_time: notifications.digest_time.value ?? "08:00",
})

// The Koha catalogue is configured on the server (CATALOG_DRIVER, KOHA_BASE_URL); this screen no longer shows it.
const teacherAssistantFrom = ({ teacher_assistant: assistant }: SystemSettings): TeacherAssistantForm => ({
  enabled: assistant.enabled.value === true,
  trusted_sites: trustedSitesFrom(assistant.trusted_sites?.value),
  ...assistantChoiceFrom({ provider: assistant.provider?.value, model: assistant.model?.value, reasoning: assistant.reasoning?.value }),
  instructions: assistantInstructionsFrom(assistant.instructions?.value),
})

const NOTIFICATIONS_DELAY_MS = 600

export default function AdminSystemSettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery(systemSettingsQuery())
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const loadError = queryErrorMessage(query, "No se pudo cargar la configuración del sistema")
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
    <>
      {loadError ? (
        <LoadErrorState message={loadError} onRetry={load} />
      ) : !settings ? (
        <LoadingSkeleton variant="settings" settingsSection="system" />
      ) : (
        <>
          {failure.message ? <FeedbackAlert message={failure.message} /> : null}

          <div className="flex flex-col gap-4">
            <SettingsAccordionSection
              value="notificaciones"
              data-tour="settings-notices"
              title="Notificaciones"
            >
              <Field orientation="horizontal" className="items-center">
                <Switch id="settings-emails" checked={notifications.emails} onCheckedChange={(emails) => setNotifications((previous) => ({ ...previous, emails }))} />
                <FieldLabel htmlFor="settings-emails">
                  Enviar el resumen diario por correo
                </FieldLabel>
              </Field>
              <Field data-invalid={Boolean(failure.fields.digest_time)}>
                <FieldLabel htmlFor="settings-digest-time" required>
                  Hora del resumen
                </FieldLabel>
                <Input
                  id="settings-digest-time"
                  value={notifications.digest_time}
                  onChange={(event) => setNotifications((previous) => ({ ...previous, digest_time: event.target.value }))}
                  type="time"
                  className="w-32"
                  aria-required="true"
                />
                {failure.fields.digest_time ? <FieldError errors={[failure.fields.digest_time]} /> : null}
              </Field>
            </SettingsAccordionSection>

            <SettingsAccordionSection
              value="asistente-docente"
              data-tour="settings-teacher-ai"
              title="Asistente del docente"
            >
              <TeacherAssistantSettings value={teacherAssistantFrom(settings)} providersReady={settings.teacher_assistant.provider?.available ?? []} />
            </SettingsAccordionSection>
          </div>
        </>
      )}
    </>
  )
}
