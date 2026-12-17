"use client"

import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ConvocationTrackingTable } from "@/components/domain/syllabus/ConvocationTrackingTable"
import { queryErrorMessage } from "@/lib/queryClient"
import { dashboardSummaryQuery } from "@/queries/dashboard"
import { setupChecklistState } from "@/state/setupChecklist"

export default function CoordinationTrackingPage() {
  const summaryQuery = useQuery(dashboardSummaryQuery())
  const summary = summaryQuery.data ?? null
  const error = queryErrorMessage(summaryQuery, "No se pudo cargar el seguimiento del proceso de sílabos")

  useEffect(() => {
    if (summary?.setup !== undefined) setupChecklistState.update(summary.setup)
  }, [summary])

  return (
    <PageFrame title="Seguimiento" size="wide" loading={!summary && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void summaryQuery.refetch()} />
      ) : !summary ? (
        <LoadingSkeleton variant="table" columns={3} filters={1} filterWidth="lg:w-44" cellLines={[2, 2, 1]} badges={[3]} actions={false} />
      ) : (
        <div className="flex flex-col gap-4">
          <ConvocationTrackingTable convocationId={summary.coordination_convocation?.convocation_id ?? null} />
        </div>
      )}
    </PageFrame>
  )
}
