"use client"

import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { coordinatorCareerQuery } from "@/queries/careerAcademics"

export default function CoordinationSupportDocumentsPage() {
  const router = useRouter()
  useAcademicCareerScope(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const scope = useQuery(coordinatorCareerQuery())

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  return (
    <PageFrame
      title="Documentos de apoyo"
      size="wide"
      actions={
        <Button type="button" onClick={() => setUploadOpen(true)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Subir documento
        </Button>
      }
    >
      <SupportDocumentsPanel manages uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} />
    </PageFrame>
  )
}
