"use client"

import { Building2, GraduationCap, Plus } from "lucide-react"
import { usePathname, useParams, useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { CatalogRecordDialog } from "@/components/domain/academic/CatalogRecordDialog"
import { CatalogSection } from "@/components/domain/academic/CatalogSection"
import { FacultyCards } from "@/components/domain/academic/FacultyCards"
import { ImportSpreadsheetDialog } from "@/components/domain/ImportSpreadsheetDialog"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { paths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { queryErrorMessage } from "@/lib/queryClient"
import { governanceQuery } from "@/queries/academic"

const careerColumns = [
  { key: "facultad", label: "Facultad" },
  { key: "codigo", label: "Código" },
  { key: "nombre", label: "Nombre" },
]
type Tab = "facultades" | "carreras"

export default function AcademicGovernancePage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useParams<{ section?: string }>()
  const searchParams = useSearchParams()
  const [careerOpen, setCareerOpen] = useState(false)
  const [facultyOpen, setFacultyOpen] = useState(false)
  const tab: Tab = searchParams.get("pestana") === "carreras" || searchParams.get("seccion") === "carrera" || params?.section === "carreras" ? "carreras" : "facultades"
  const createLabel = tab === "carreras" ? "Crear carrera" : "Crear facultad"
  const periodRoute = searchParams.get("seccion") === "periodo" || params?.section === "periodos-academicos"
  const query = useQuery({ ...governanceQuery(), enabled: !periodRoute })
  const data = query.data ?? null
  const loading = query.isPending || query.isFetching
  const error = queryErrorMessage(query, "No se pudieron cargar las facultades y carreras")

  useEffect(() => {
    if (query.data === null) router.replace(paths.dashboard)
    else if (periodRoute) router.replace(paths.admin.convocations)
  }, [periodRoute, query.data, router])

  const changeTab = (value: string): void => {
    const base = params?.section ? pathname.replace(/\/[^/]+$/, "") : pathname
    router.replace(value === "carreras" ? `${base}?pestana=carreras` : base, { scroll: false })
  }

  const load = (): Promise<void> => query.refetch().then(() => undefined)

  const changed = async (notice: string): Promise<void> => {
    toast.success(notice)
    await load()
  }

  return (
    <>
      <PageFrame
        title="Facultades y carreras"
        size="wide"
        loading={!data && !error}
        actionsSkeleton={loading && !data ? (tab === "carreras" ? ["w-44", "w-34"] : ["w-36"]) : []}
        actions={
          <>
            {data && tab === "carreras" ? (
              <ImportSpreadsheetDialog title="Importar carreras" kind="careers" templateName="plantilla-carreras.xlsx" columns={careerColumns} onImported={(message) => void changed(message)} />
            ) : null}
            {data ? (
              <Button type="button" className="w-full max-sm:size-14 max-sm:rounded-full max-sm:p-0 sm:w-auto" aria-label={createLabel} onClick={() => (tab === "carreras" ? setCareerOpen(true) : setFacultyOpen(true))}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                <span className="max-sm:hidden">{createLabel}</span>
              </Button>
            ) : null}
          </>
        }
      >
        {error ? <LoadErrorState message={error} onRetry={() => void load()} /> : null}
        {loading && !data && !error ? (
          <div className="flex flex-col gap-4" data-skeleton={tab === "carreras" ? "career-table" : "faculty-cards"}>
            <Skeleton className="h-9 w-64 max-w-full" />
            <div className="flex gap-3">
              <Skeleton className="h-(--control-height) min-w-0 flex-1" />
              {tab === "carreras" ? <Skeleton className="h-(--control-height) w-96 max-lg:hidden" /> : null}
              <Skeleton className="h-(--control-height) w-44 max-lg:hidden" />
            </div>
            {tab === "carreras" ? (
              <LoadingSkeleton variant="table-body" columns={3} rows={3} search={false} actions={false} pagination={false} badges={[3]} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="overflow-hidden rounded-xl border bg-card">
                    <div className="flex h-32 items-center justify-center border-b p-4">
                      <Skeleton className="h-16 w-32" />
                    </div>
                    <div className="flex flex-col gap-2 p-4">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3.5 w-20" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {data ? (
          <Tabs value={tab} onValueChange={changeTab} className="gap-4">
            <TabsList className="justify-start" aria-label="Vistas de facultades y carreras">
              <TabsTrigger value="facultades" className="flex-none gap-2 px-3">
                <Building2 aria-hidden="true" />
                Facultades
              </TabsTrigger>
              <TabsTrigger value="carreras" className="flex-none gap-2 px-3">
                <GraduationCap aria-hidden="true" />
                Carreras
              </TabsTrigger>
            </TabsList>
            <TabsContent value="facultades">
              <FacultyCards catalogs={data.catalogs} onChanged={(message) => void changed(message)} />
            </TabsContent>
            <TabsContent value="carreras">
              <CatalogSection catalogs={data.catalogs} />
            </TabsContent>
          </Tabs>
        ) : null}
      </PageFrame>
      {data ? <CatalogRecordDialog open={facultyOpen} onOpenChange={setFacultyOpen} showTrigger={false} entity="facultad" options={data.options} onSaved={(message) => void changed(message)} /> : null}
      {data ? <CatalogRecordDialog open={careerOpen} onOpenChange={setCareerOpen} showTrigger={false} entity="carrera" options={data.options} onSaved={(message) => void changed(message)} /> : null}
    </>
  )
}
