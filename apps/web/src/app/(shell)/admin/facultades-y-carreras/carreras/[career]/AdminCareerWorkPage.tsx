"use client"

import { useQuery } from "@tanstack/react-query"
import { useParams } from "next/navigation"
import { AdminCareerStructurePending, CoordinationAcademicStructurePage, type AcademicStructureMode } from "@/app/(shell)/coordinacion/malla/CoordinationAcademicStructurePage"
import CoordinationCareerProjectPage, { AdminCareerProjectPending } from "@/app/(shell)/coordinacion/proyecto-carrera/banco-de-opciones/CoordinationCareerProjectPage"
import CoordinationSupportDocumentsPage, { AdminCareerDocumentsPending } from "@/app/(shell)/coordinacion/proyecto-carrera/documentos-apoyo/CoordinationSupportDocumentsPage"
import { CareerDataPage, CareerDataPending, InactiveCareerNotice } from "@/components/domain/academic/CareerDataPage"
import { sameCode, useCodeLookup } from "@/composables/useCodeLookup"
import { queryErrorMessage } from "@/lib/queryClient"
import { governanceQuery } from "@/queries/academic"

export type AdminCareerWork = AcademicStructureMode | "project" | "documents" | "data"

export default function AdminCareerWorkPage({ work }: { work: AdminCareerWork }) {
  const code = String(useParams<{ career?: string }>()?.career ?? "")
  const governance = useQuery(governanceQuery())
  const careerId = useCodeLookup(code, governance, (data) => data.catalogs.careers.find((career) => sameCode(career.code, code))?.id)

  if (careerId === null) {
    const error = queryErrorMessage(governance, "No se pudo abrir la carrera")
    const retry = (): void => void governance.refetch()
    if (work === "data") return <CareerDataPending careerCode={code} error={error} onRetry={retry} />
    if (work === "project") return <AdminCareerProjectPending careerCode={code} error={error} onRetry={retry} />
    if (work === "documents") return <AdminCareerDocumentsPending careerCode={code} error={error} onRetry={retry} />

    return <AdminCareerStructurePending mode={work} careerCode={code} error={error} onRetry={retry} />
  }

  const record = governance.data?.catalogs.careers.find((career) => career.id === careerId) ?? null
  if (work === "data") {
    if (!record || !governance.data) return <CareerDataPending careerCode={code} error={null} onRetry={() => void governance.refetch()} />
    return <CareerDataPage key={[record.id, record.code, record.name, record.faculty_id, record.active].join("|")} career={record} faculties={governance.data.catalogs.faculties} />
  }
  if (record?.active === false) return <InactiveCareerNotice career={record} work={work} />

  const adminCareer = { id: careerId, code }
  if (work === "project") return <CoordinationCareerProjectPage key={careerId} adminCareer={adminCareer} />
  if (work === "documents") return <CoordinationSupportDocumentsPage key={careerId} adminCareer={{ ...adminCareer, name: record?.name ?? "" }} />

  return <CoordinationAcademicStructurePage key={careerId} mode={work} adminCareer={adminCareer} />
}
