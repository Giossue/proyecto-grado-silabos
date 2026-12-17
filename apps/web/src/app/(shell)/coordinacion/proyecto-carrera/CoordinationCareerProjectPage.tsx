"use client"

import { Plus } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { AdminCareerBackLink, AdminCareerTabs, type AdminCareer } from "@/components/domain/academic/AdminCareerNavigation"
import { OptionBankPanel, OptionBankSkeleton } from "@/components/domain/academic/OptionBankPanel"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { Button } from "@/components/ui/button"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { queryErrorMessage } from "@/lib/queryClient"
import { coordinatorCareerQuery, scheduledSubjectsQuery } from "@/queries/careerAcademics"

const PAGE_TITLE = "Proyecto de carrera"
const LOAD_ERROR = "No se pudo cargar el proyecto de carrera"
const BANK_TITLE = "Banco de opciones"
const DOCUMENTS_TAB = "documentos"

const bankSkeleton = <OptionBankSkeleton />

/** Administration's screen while the career of the address is being found. */
export function AdminCareerProjectPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title={PAGE_TITLE} size="wide" loading={!error} actionsSkeleton={error ? [] : ["w-36"]} eyebrow={<AdminCareerBackLink />}>
      <AdminCareerTabs careerCode={careerCode} current="project" />
      {error ? <LoadErrorState message={error} onRetry={onRetry} /> : bankSkeleton}
    </PageFrame>
  )
}

export default function CoordinationCareerProjectPage({ adminCareer = null }: { adminCareer?: AdminCareer | null }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const careerId = adminCareer?.id ?? null
  useAcademicCareerScope(careerId)
  const [addOpen, setAddOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const scope = useQuery(coordinatorCareerQuery(careerId))
  const query = useQuery({ ...scheduledSubjectsQuery(careerId), enabled: typeof scope.data === "string" })
  const data = query.data ?? null
  const loadError = queryErrorMessage(scope, LOAD_ERROR) ?? queryErrorMessage(query, LOAD_ERROR)

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  const load = (): Promise<void> => Promise.all([scope.refetch(), query.refetch()]).then(() => undefined)

  const oldDocumentsAddress = careerId === null && searchParams.get("tab") === DOCUMENTS_TAB
  useEffect(() => {
    if (oldDocumentsAddress) router.replace(paths.coordination.supportDocuments)
  }, [oldDocumentsAddress, router])

  const profileLock = data?.career.profile_lock_reason ?? null
  const loading = !data && !loadError
  const title = careerId && data ? `Proyecto de ${data.career.name}` : careerId ? PAGE_TITLE : BANK_TITLE
  const bank = loadError ? (
    <LoadErrorState message={loadError} onRetry={() => void load()} />
  ) : data ? (
    <div data-tour="option-bank">
      <OptionBankPanel careerId={careerId} lockReason={profileLock} addOpen={addOpen} onAddOpenChange={setAddOpen} onPanelChange={setPanelOpen} />
    </div>
  ) : (
    bankSkeleton
  )

  return (
    <PageFrame
      title={title}
      eyebrow={careerId ? <AdminCareerBackLink /> : null}
      size="wide"
      loading={loading}
      actionsSkeleton={loading ? ["w-36"] : []}
      banner={profileLock ? <ProcessLockAlert banner message={profileLock} hideAction /> : null}
      actions={
        data && !profileLock ? (
          <Button type="button" variant={panelOpen ? "outline" : "default"} onClick={() => setAddOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nuevo grupo
          </Button>
        ) : null
      }
    >
      {adminCareer ? <AdminCareerTabs careerCode={adminCareer.code} current="project" /> : null}
      {bank}
    </PageFrame>
  )
}
