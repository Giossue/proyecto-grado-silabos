"use client"

import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { AdminCareerBackLink, AdminCareerPicker, AdminCareerTabs, type AdminCareer } from "@/components/domain/academic/AdminCareerNavigation"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { coordinatorCareerQuery } from "@/queries/careerAcademics"

const PAGE_TITLE = "Documentos de apoyo"

/** Administration's screen while the career of the address is being found. */
export function AdminCareerDocumentsPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title={PAGE_TITLE} size="wide" loading={!error} actionsSkeleton={error ? [] : ["w-43.5"]} eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerPicker careerCode={careerCode} current="documents" />}>
      <AdminCareerTabs careerCode={careerCode} current="documents" />
      {error ? <LoadErrorState message={error} onRetry={onRetry} /> : <LoadingSkeleton rows={4} columns={4} filters="mobile" numbers={[2]} actions={3} cardLines={0} cardFields={2} />}
    </PageFrame>
  )
}

export default function CoordinationSupportDocumentsPage({ adminCareer = null }: { adminCareer?: (AdminCareer & { name: string }) | null }) {
  const router = useRouter()
  const careerId = adminCareer?.id ?? null
  useAcademicCareerScope(careerId)
  const [uploadOpen, setUploadOpen] = useState(false)
  const scope = useQuery(coordinatorCareerQuery(careerId))

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  return (
    <PageFrame
      title={adminCareer ? `${PAGE_TITLE} de ${adminCareer.name}` : PAGE_TITLE}
      eyebrow={adminCareer ? <AdminCareerBackLink /> : null}
      switcher={adminCareer ? <AdminCareerPicker careerCode={adminCareer.code} current="documents" /> : undefined}
      size="wide"
      actions={
        <Button type="button" onClick={() => setUploadOpen(true)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Subir documento
        </Button>
      }
    >
      {adminCareer ? <AdminCareerTabs careerCode={adminCareer.code} current="documents" /> : null}
      <SupportDocumentsPanel manages careerId={careerId} uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} />
    </PageFrame>
  )
}
