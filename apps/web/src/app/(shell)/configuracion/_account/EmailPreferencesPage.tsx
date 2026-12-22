"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { updateEmailPreferences, type EmailNoticeOption } from "@/api/emailPreferences"
import { EmptyState } from "@/components/domain/EmptyState"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SETTINGS_THIRD_CARD, SETTINGS_WHOLE_ROW, SettingsSection } from "@/components/domain/SettingsAccordionSection"
import { Field, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { errorMessage, queryErrorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { accountKeys, emailPreferencesQuery } from "@/queries/account"

const chosenFrom = (options: EmailNoticeOption[]): Record<string, boolean> => Object.fromEntries(options.map((option) => [option.type, option.enabled]))

export default function EmailPreferencesPage() {
  const queryClient = useQueryClient()
  const query = useQuery(emailPreferencesQuery())
  const options = query.data?.options ?? null
  const [edited, setEdited] = useState<Record<string, boolean> | null>(null)
  const chosen = edited ?? chosenFrom(options ?? [])
  const loadError = queryErrorMessage(query, "No se pudieron cargar sus avisos por correo")
  const saving = useMutation({
    mutationFn: (preferences: Record<string, boolean>) => updateEmailPreferences(preferences),
    onSuccess: (result) => {
      queryClient.setQueryData(accountKeys.emailPreferences(), result)
      setEdited(null)
      toast.success("Avisos por correo guardados")
    },
  })
  const saveError = saving.isError ? errorMessage(saving.error, "No se pudieron guardar sus avisos por correo") : null

  const load = (): void => {
    void query.refetch()
  }

  const all = options ?? []

  const toggle = (type: string, checked: boolean): void => {
    const next = { ...chosen, [type]: checked }
    setEdited(next)
    saving.mutate(next, { onError: () => setEdited(null) })
  }

  return (
    <>
      {loadError ? (
        <div className={SETTINGS_WHOLE_ROW}>
          <LoadErrorState message={loadError} onRetry={load} />
        </div>
      ) : !options ? (
        <LoadingSkeleton variant="settings" settingsSection="email" rows={1} />
      ) : (
        <div data-tour="email-notices" className={cn("flex min-w-0 flex-col gap-6", SETTINGS_THIRD_CARD)}>
          {saveError ? <FeedbackAlert message={saveError} /> : null}
          {options.length === 0 ? (
            <EmptyState title="Su rol no recibe avisos por correo" />
          ) : (
            <SettingsSection id="email-notices-section" title="Notificaciones" className="grow">
              {all.map((option) => (
                <Field key={option.type} orientation="horizontal" className="items-center">
                  <Switch id={`email-notice-${option.type}`} checked={chosen[option.type] ?? false} disabled={saving.isPending} onCheckedChange={(checked) => toggle(option.type, checked)} />
                  <FieldLabel htmlFor={`email-notice-${option.type}`}>{option.label}</FieldLabel>
                </Field>
              ))}
            </SettingsSection>
          )}
        </div>
      )}
    </>
  )
}
