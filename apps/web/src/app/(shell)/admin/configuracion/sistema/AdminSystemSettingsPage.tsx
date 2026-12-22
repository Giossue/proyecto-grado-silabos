"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useState } from "react"
import { assistantInstructionsFrom, DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { DEFAULT_ASSISTANT_PROVIDER, assistantProviderFrom } from "@silabos/shared/lib/assistantProviders"
import { trustedSitesFrom } from "@silabos/shared/schemas/operations"
import { ApiError } from "@/api/client"
import { updateSystemSettings, type SettingsSection, type SystemSettings } from "@/api/systemSettings"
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
import { TeacherAssistantSettings, type TeacherAssistantForm } from "./TeacherAssistantSettings"

type NotificationsForm = { emails: boolean; digest_time: string }
// The Koha catalogue is configured on the server (CATALOG_DRIVER, KOHA_BASE_URL); this screen no longer shows it.
type Forms = { notifications: NotificationsForm; teacherAssistant: TeacherAssistantForm }
type Snapshot = { notifications: string; teacherAssistant: string }

const EMPTY_SNAPSHOT: Snapshot = { notifications: "", teacherAssistant: "" }

const formsFrom = (value: SystemSettings): Forms => ({
  notifications: {
    emails: value.notifications.emails.value ?? true,
    digest_time: value.notifications.digest_time.value ?? "08:00",
  },
  teacherAssistant: {
    enabled: value.teacher_assistant.enabled.value === true,
    trusted_sites: trustedSitesFrom(value.teacher_assistant.trusted_sites?.value),
    provider: assistantProviderFrom(value.teacher_assistant.provider?.value),
    instructions: assistantInstructionsFrom(value.teacher_assistant.instructions?.value),
  },
})

const snapshot = ({ notifications, teacherAssistant }: Forms): Snapshot => ({
  notifications: JSON.stringify(notifications),
  teacherAssistant: JSON.stringify(teacherAssistant),
})

const NOTIFICATIONS_DELAY_MS = 600

export default function AdminSystemSettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery(systemSettingsQuery())
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const loadError = queryErrorMessage(query, "No se pudo cargar la configuración del sistema")
  const [saving, setSaving] = useState<SettingsSection | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [requestError, setRequestError] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationsForm>({ emails: true, digest_time: "08:00" })
  const [teacherAssistant, setTeacherAssistant] = useState<TeacherAssistantForm>({ enabled: false, trusted_sites: [], provider: DEFAULT_ASSISTANT_PROVIDER, instructions: DEFAULT_INSTRUCTIONS })
  const [baseline, setBaseline] = useState<Snapshot>(EMPTY_SNAPSHOT)

  if (query.data && query.data !== settings) {
    const forms = formsFrom(query.data)
    setSettings(query.data)
    setNotifications(forms.notifications)
    setTeacherAssistant(forms.teacherAssistant)
    setBaseline(snapshot(forms))
  }

  const load = (): void => {
    void query.refetch()
  }

  const current = snapshot({ notifications, teacherAssistant })
  const dirty = {
    notificaciones: current.notifications !== baseline.notifications,
    "asistente-docente": current.teacherAssistant !== baseline.teacherAssistant,
  }

  const save = async (section: SettingsSection): Promise<void> => {
    setSaving(section)
    setErrors({})
    setRequestError(null)
    const body: Record<string, unknown> = section === "notificaciones" ? { ...notifications } : { ...teacherAssistant }
    try {
      queryClient.setQueryData(configurationKeys.systemSettings(), await updateSystemSettings(section, body))
      toast.success("Ajustes guardados")
    } catch (reason) {
      if (reason instanceof ApiError) {
        const failed: Record<string, string> = Object.fromEntries(Object.entries(reason.errors).map(([key, values]) => [key, values[0] ?? reason.message]))
        setErrors(failed)
        if (Object.keys(failed).length === 0) setRequestError(reason.message)
      } else {
        setRequestError("No se pudieron guardar los ajustes")
      }
    } finally {
      setSaving(null)
    }
  }

  const saveNotifications = useEffectEvent((): void => {
    void save("notificaciones")
  })
  const notificationsChanged = dirty.notificaciones
  const notificationsTime = notifications.digest_time
  useEffect(() => {
    if (!notificationsChanged || !/^\d{2}:\d{2}$/.test(notificationsTime)) return
    const timer = window.setTimeout(saveNotifications, NOTIFICATIONS_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [notificationsChanged, notificationsTime, current.notifications])

  return (
    <>
      {loadError ? (
        <LoadErrorState message={loadError} onRetry={load} />
      ) : !settings ? (
        <LoadingSkeleton variant="settings" settingsSection="system" />
      ) : (
        <>
          {requestError ? <FeedbackAlert message={requestError} /> : null}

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
              <Field data-invalid={Boolean(errors.digest_time)}>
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
                {errors.digest_time ? <FieldError errors={[errors.digest_time]} /> : null}
              </Field>
            </SettingsAccordionSection>

            <SettingsAccordionSection
              value="asistente-docente"
              data-tour="settings-teacher-ai"
              title="Asistente del docente"
            >
              <TeacherAssistantSettings
                value={teacherAssistant}
                onChange={setTeacherAssistant}
                providersReady={settings.teacher_assistant.provider?.available ?? []}
                errors={errors}
                saving={saving === "asistente-docente"}
                saveDisabled={saving !== null || !dirty["asistente-docente"]}
                onSave={() => void save("asistente-docente")}
              />
            </SettingsAccordionSection>
          </div>
        </>
      )}
    </>
  )
}
