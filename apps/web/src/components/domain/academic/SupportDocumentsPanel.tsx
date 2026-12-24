"use client"

import { FileText } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { careerFilePath, type CareerSupportDocuments, type StoredSupportDocument } from "@/api/support-documents"
import { SupportDocumentFile } from "@/components/domain/academic/SupportDocumentFile"
import { pollWhileReading } from "@/components/domain/academic/supportDocumentStage"
import { SupportDocumentTitle } from "@/components/domain/academic/SupportDocumentTitle"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { SupportDocumentsLoadingSkeleton } from "@/components/domain/loading/SupportDocumentsLoadingSkeleton"
import { Card } from "@/components/ui/card"
import { queryErrorMessage } from "@/lib/queryClient"
import { notificationKeys } from "@/queries/notifications"
import { coordinationSupportDocumentsQuery } from "@/queries/supportDocuments"
import { useSession } from "@/state/session"

export function SupportDocumentsPanel({ careerId = null }: { careerId?: string | null }) {
  const queryClient = useQueryClient()
  const { session } = useSession()
  const listQuery = coordinationSupportDocumentsQuery(careerId, session?.active_role?.career_id)
  const query = useQuery({ ...listQuery, refetchInterval: (current) => pollWhileReading(current.state.data?.data) })
  const loadError = queryErrorMessage(query, "No se pudieron cargar los documentos")

  const change = async (typeId: string, document: StoredSupportDocument | null): Promise<void> => {
    await queryClient.cancelQueries({ queryKey: listQuery.queryKey })
    queryClient.setQueryData(listQuery.queryKey, (current: CareerSupportDocuments | undefined) => current && { ...current, data: current.data.map((entry) => (entry.id === typeId ? { ...entry, document } : entry)) })
    void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() })
  }

  if (!query.data) return loadError ? <LoadErrorState message={loadError} onRetry={() => void query.refetch()} /> : <SupportDocumentsLoadingSkeleton />
  const { data: entries, career } = query.data
  if (entries.length === 0) return <EmptyState icon={FileText} title="Administración todavía no define qué documentos se piden" />

  return (
    <Card data-tour="support-documents" className="gap-0 px-(--card-spacing) py-2">
      <ul aria-label="Documentos de apoyo" className="@container divide-y">
        {entries.map((entry) => {
          const inputId = `support-document-${entry.id}`
          return (
            <li key={entry.id} className="grid items-start gap-3 py-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:gap-6">
              <SupportDocumentTitle entry={entry} editable={!entry.institutional} inputId={inputId} className="@2xl:pt-1.5" />
              <SupportDocumentFile entry={entry} filePath={entry.institutional ? null : careerFilePath(careerId, career, entry.id)} inputId={inputId} onChange={(document) => change(entry.id, document)} />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
