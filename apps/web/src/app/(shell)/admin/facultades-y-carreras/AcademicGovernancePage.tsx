"use client"

import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { CatalogRecordDialog } from "@/components/domain/academic/CatalogRecordDialog"
import { CatalogSection } from "@/components/domain/academic/CatalogSection"
import { FacultyCards } from "@/components/domain/academic/FacultyCards"
import { ImportSpreadsheetMenu } from "@/components/domain/ImportSpreadsheetMenu"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { paths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { queryErrorMessage } from "@/lib/queryClient"
import { governanceQuery } from "@/queries/academic"

const careerColumns = [
  { key: "facultad", label: "Facultad" },
  { key: "codigo", label: "Código" },
  { key: "nombre", label: "Nombre" },
]
export type GovernanceView = "facultades" | "carreras"

export default function AcademicGovernancePage({ view }: { view: GovernanceView }) {
  const router = useRouter()
  const [careerOpen, setCareerOpen] = useState(false)
  const [facultyOpen, setFacultyOpen] = useState(false)
  const careers = view === "carreras"
  const title = careers ? "Carreras" : "Facultades"
  const createLabel = careers ? "Crear carrera" : "Crear facultad"
  const query = useQuery(governanceQuery())
  const data = query.data ?? null
  const loading = query.isPending || query.isFetching
  const error = queryErrorMessage(query, careers ? "No se pudieron cargar las carreras" : "No se pudieron cargar las facultades")

  useEffect(() => {
    if (query.data === null) router.replace(paths.dashboard)
  }, [query.data, router])

  const load = (): Promise<void> => query.refetch().then(() => undefined)

  const changed = async (notice: string): Promise<void> => {
    toast.success(notice)
    await load()
  }

  return (
    <>
      <PageFrame
        title={title}
        size="wide"
        loading={!data && !error}
        actionsSkeleton={loading && !data ? (careers ? ["w-(--control-height)", "w-34"] : ["w-36"]) : []}
        actions={
          <>
            {data && careers ? (
              <ImportSpreadsheetMenu title="Importar carreras" kind="careers" templateName="plantilla-carreras.xlsx" columns={careerColumns} onImported={(message) => void changed(message)} />
            ) : null}
            {data ? (
              <Button type="button" className="w-full max-sm:size-14 max-sm:rounded-full max-sm:p-0 sm:w-auto" aria-label={createLabel} onClick={() => (careers ? setCareerOpen(true) : setFacultyOpen(true))}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                <span className="max-sm:hidden">{createLabel}</span>
              </Button>
            ) : null}
          </>
        }
      >
        {error ? <LoadErrorState message={error} onRetry={() => void load()} /> : null}
        {loading && !data && !error ? (
          <div className="flex flex-col gap-4" data-skeleton={careers ? "career-table" : "faculty-cards"}>
            <div className="flex gap-3">
              <Skeleton className="h-(--control-height) min-w-0 flex-1" />
              {careers ? <Skeleton className="h-(--control-height) w-96 max-lg:hidden" /> : null}
              <Skeleton className="h-(--control-height) w-44 max-lg:hidden" />
            </div>
            {careers ? (
              <LoadingSkeleton variant="table-body" columns={3} rows={3} search={false} actions={false} pagination={false} badges={[3]} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="overflow-hidden rounded-xl border bg-card">
                    <div className="flex h-32 items-center justify-center border-b p-4">
                      <Skeleton className="h-16 w-32" />
                    </div>
                    <div className="flex flex-col gap-2 p-4">
                      <Skeleton className="h-4 w-3/4" />
                      <div className="flex items-center justify-between gap-3">
                        <Skeleton className="h-3.5 w-20" />
                        <div className="flex gap-2">
                          <Skeleton className="size-(--control-height-sm)" />
                          <Skeleton className="size-(--control-height-sm)" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {data ? (
          careers ? <CatalogSection catalogs={data.catalogs} /> : <FacultyCards catalogs={data.catalogs} onChanged={(message) => void changed(message)} />
        ) : null}
      </PageFrame>
      {data ? <CatalogRecordDialog open={facultyOpen} onOpenChange={setFacultyOpen} showTrigger={false} entity="facultad" options={data.options} onSaved={(message) => void changed(message)} /> : null}
      {data ? <CatalogRecordDialog open={careerOpen} onOpenChange={setCareerOpen} showTrigger={false} entity="carrera" options={data.options} onSaved={(message) => void changed(message)} /> : null}
    </>
  )
}
