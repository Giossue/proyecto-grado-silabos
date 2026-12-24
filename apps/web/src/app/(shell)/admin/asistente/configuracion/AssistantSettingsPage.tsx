"use client"

import { useQuery } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { assistantInstructionsFrom } from "@silabos/shared/lib/assistantInstructions"
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { trustedSitesFrom } from "@silabos/shared/schemas/operations"
import type { SystemSettings } from "@/api/systemSettings"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { queryErrorMessage } from "@/lib/queryClient"
import { mergeUrlParams } from "@/lib/urlFilters"
import { systemSettingsQuery } from "@/queries/configuration"
import type { TeacherAssistantForm } from "./AssistantNodeForm"
import { TeacherAssistantSettings, type AssistantFlowName } from "./TeacherAssistantSettings"

const teacherAssistantFrom = ({ teacher_assistant: assistant }: SystemSettings): TeacherAssistantForm => ({
  enabled: assistant.enabled.value === true,
  trusted_sites: trustedSitesFrom(assistant.trusted_sites?.value),
  ...assistantChoiceFrom({ provider: assistant.provider?.value, model: assistant.model?.value, reasoning: assistant.reasoning?.value }),
  instructions: assistantInstructionsFrom(assistant.instructions?.value),
})

const FLOWS: Record<AssistantFlowName, string> = { chat: "Chat", documentos: "Documentos" }
const flowFrom = (value: string | null): AssistantFlowName => (value === "documentos" ? value : "chat")

export default function AssistantSettingsPage() {
  const params = useSearchParams()
  const [flow, setFlow] = useState(() => flowFrom(params.get("flujo")))
  const query = useQuery(systemSettingsQuery())
  const error = queryErrorMessage(query, "No se pudo cargar la configuración del asistente")
  const settings = query.data

  const choose = (next: string): void => {
    const chosen = flowFrom(next)
    setFlow(chosen)
    mergeUrlParams({ flujo: chosen === "chat" ? "" : chosen })
  }

  return (
    <PageFrame
      title="Configuración del asistente"
      size="wide"
      actions={
        <Tabs value={flow} onValueChange={choose} data-tour="assistant-flows">
          <TabsList aria-label="Flujos de la IA">
            {Object.entries(FLOWS).map(([name, label]) => (
              <TabsTrigger key={name} value={name}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      {settings ? (
        <Card data-tour="assistant-settings">
          <CardContent>
            <TeacherAssistantSettings flow={flow} value={teacherAssistantFrom(settings)} providersReady={settings.teacher_assistant.provider?.available ?? []} />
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
