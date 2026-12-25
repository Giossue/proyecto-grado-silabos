"use client"

import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { AdminCareerBackLink, AdminCareerSwitcher, type AdminCareer } from "@/components/domain/academic/AdminCareerNavigation"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { SupportDocumentsLoadingSkeleton } from "@/components/domain/loading/SupportDocumentsLoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { coordinatorCareerQuery } from "@/queries/careerAcademics"

const PAGE_TITLE = "Documentos de apoyo"

/** Administration's screen while the career of the address is being found. */
export function AdminCareerDocumentsPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title={PAGE_TITLE} size="standard" loading={!error} eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerSwitcher careerCode={careerCode} current="documents" />}>
      {error ? <LoadErrorState message={error} onRetry={onRetry} /> : <SupportDocumentsLoadingSkeleton />}
    </PageFrame>
  )
}

export default function CoordinationSupportDocumentsPage({ adminCareer = null }: { adminCareer?: (AdminCareer & { name: string }) | null }) {
  const router = useRouter()
  const careerId = adminCareer?.id ?? null
  useAcademicCareerScope(careerId)
  const scope = useQuery(coordinatorCareerQuery(careerId))

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  return (
    <PageFrame
      title={adminCareer ? `${PAGE_TITLE} de ${adminCareer.name}` : PAGE_TITLE}
      eyebrow={adminCareer ? <AdminCareerBackLink /> : null}
      switcher={adminCareer ? <AdminCareerSwitcher careerCode={adminCareer.code} current="documents" /> : undefined}
      size="standard"
    >
      <SupportDocumentsPanel careerId={careerId} />
    </PageFrame>
  )
}
