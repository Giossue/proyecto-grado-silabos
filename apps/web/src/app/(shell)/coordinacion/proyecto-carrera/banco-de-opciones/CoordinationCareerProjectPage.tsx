"use client"

import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { AdminCareerBackLink, AdminCareerPicker, AdminCareerTabs, type AdminCareer } from "@/components/domain/academic/AdminCareerNavigation"
import { OptionBankPanel, OptionBankSkeleton } from "@/components/domain/academic/OptionBankPanel"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { Button } from "@/components/ui/button"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { queryErrorMessage } from "@/lib/queryClient"
import { coordinatorCareerQuery, scheduledSubjectsQuery } from "@/queries/careerAcademics"
import { useDeadline } from "@/state/deadline"
import { CAREER_PROFILE_FINALIZED } from "@silabos/shared/lib/careerProfileLock"

const LOAD_ERROR = "No se pudo cargar el banco de opciones"
const BANK_TITLE = "Banco de opciones"

/** Administration's screen while the career of the address is being found. */
export function AdminCareerProjectPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title={BANK_TITLE} size="wide" loading={!error} actionsSkeleton={error ? [] : ["w-35.5"]} eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerPicker careerCode={careerCode} current="project" />}>
      <AdminCareerTabs careerCode={careerCode} current="project" />
      {error ? <LoadErrorState message={error} onRetry={onRetry} /> : <OptionBankSkeleton />}
    </PageFrame>
  )
}

export default function CoordinationCareerProjectPage({ adminCareer = null }: { adminCareer?: AdminCareer | null }) {
  const router = useRouter()
  const careerId = adminCareer?.id ?? null
  useAcademicCareerScope(careerId)
  const { deadline } = useDeadline()
  const [addOpen, setAddOpen] = useState(false)
  const scope = useQuery(coordinatorCareerQuery(careerId))
  const query = useQuery({ ...scheduledSubjectsQuery(careerId), enabled: typeof scope.data === "string" })
  const data = query.data ?? null
  const loadError = queryErrorMessage(scope, LOAD_ERROR) ?? queryErrorMessage(query, LOAD_ERROR)

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  const load = (): Promise<void> => Promise.all([scope.refetch(), query.refetch()]).then(() => undefined)

  const profileLock = data?.career.profile_lock_reason ?? null
  const loading = !data && !loadError
  const closed = !adminCareer && deadline?.state === "closed"
  const title = careerId && data ? `${BANK_TITLE} de ${data.career.name}` : BANK_TITLE
  const bank = loadError ? (
    <LoadErrorState message={loadError} onRetry={() => void load()} />
  ) : data ? (
    <div data-tour="option-bank">
      <OptionBankPanel careerId={careerId} lockReason={profileLock} addOpen={addOpen} onAddOpenChange={setAddOpen} />
    </div>
  ) : (
    <OptionBankSkeleton actions={!closed} />
  )

  return (
    <PageFrame
      title={title}
      eyebrow={careerId ? <AdminCareerBackLink /> : null}
      switcher={adminCareer ? <AdminCareerPicker careerCode={adminCareer.code} current="project" /> : undefined}
      size="wide"
      loading={loading}
      actionsSkeleton={loading && !closed ? ["w-35.5"] : []}
      actions={
        data && !profileLock ? (
          <Button type="button" onClick={() => setAddOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nuevo grupo
          </Button>
        ) : null
      }
    >
      {adminCareer ? <AdminCareerTabs careerCode={adminCareer.code} current="project" /> : null}
      {profileLock || (loading && closed) ? <ProcessLockAlert bar message={profileLock ?? CAREER_PROFILE_FINALIZED} hideAction /> : null}
      {bank}
    </PageFrame>
  )
}
