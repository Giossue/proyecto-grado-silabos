"use client"

import { useQuery } from "@tanstack/react-query"
import { assistantInstructionsFrom } from "@silabos/shared/lib/assistantInstructions"
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { trustedSitesFrom } from "@silabos/shared/schemas/operations"
import type { SystemSettings } from "@/api/systemSettings"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Card, CardContent } from "@/components/ui/card"
import { queryErrorMessage } from "@/lib/queryClient"
import { systemSettingsQuery } from "@/queries/configuration"
import type { TeacherAssistantForm } from "./AssistantNodeForm"
import { TeacherAssistantSettings } from "./TeacherAssistantSettings"

const teacherAssistantFrom = ({ teacher_assistant: assistant }: SystemSettings): TeacherAssistantForm => ({
  enabled: assistant.enabled.value === true,
  trusted_sites: trustedSitesFrom(assistant.trusted_sites?.value),
  ...assistantChoiceFrom({ provider: assistant.provider?.value, model: assistant.model?.value, reasoning: assistant.reasoning?.value }),
  instructions: assistantInstructionsFrom(assistant.instructions?.value),
})

export default function AssistantSettingsPage() {
  const query = useQuery(systemSettingsQuery())
  const error = queryErrorMessage(query, "No se pudo cargar la configuración del asistente")
  const settings = query.data

  return (
    <PageFrame title="Configuración del asistente" size="wide">
      {settings ? (
        <Card data-tour="assistant-settings">
          <CardContent>
            <TeacherAssistantSettings value={teacherAssistantFrom(settings)} providersReady={settings.teacher_assistant.provider?.available ?? []} />
          </CardContent>
        </Card>
      ) : error ? (
        <LoadErrorState message={error} onRetry={() => void query.refetch()} />
      ) : (
        <LoadingSkeleton variant="settings" settingsSection="assistant" />
      )}
    </PageFrame>
  )
}
