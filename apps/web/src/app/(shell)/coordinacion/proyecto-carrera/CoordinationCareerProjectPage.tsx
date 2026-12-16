"use client"

import { FileText, ListChecks, Plus, Sparkles } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { getOptionBank, optionBankKeys } from "@/api/option-bank"
import { useEffect, useState } from "react"
import { AdminCareerBackLink, AdminCareerTabs, type AdminCareer } from "@/components/domain/academic/AdminCareerNavigation"
import { OptionBankPanel, OptionBankSkeleton } from "@/components/domain/academic/OptionBankPanel"
import { OptionBankProposalDialog } from "@/components/domain/academic/OptionBankProposalDialog"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAcademicCareerScope } from "@/composables/useAcademicCareerScope"
import { paths } from "@/lib/routes"
import { cn } from "@/lib/utils"
import { queryErrorMessage } from "@/lib/queryClient"
import { coordinatorCareerQuery, scheduledSubjectsQuery } from "@/queries/careerAcademics"

const PAGE_TITLE = "Proyecto de carrera"
const LOAD_ERROR = "No se pudo cargar el proyecto de carrera"
const BANK_TITLE = "Banco de opciones"
const OPTIONS_TAB = "banco-de-opciones"
const DOCUMENTS_TAB = "documentos"

function TabsSkeleton() {
  return (
    <div data-skeleton="table-tabs" className="flex h-(--control-height) w-fit items-center gap-0.5 rounded-lg bg-muted p-[3px]" aria-hidden="true">
      {["w-36", "w-36"].map((width, index) => (
        <div key={index} className="flex h-full items-center gap-2 px-3">
          <Skeleton className="size-4" />
          <Skeleton className={cn("h-4", width)} />
        </div>
      ))}
    </div>
  )
}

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
  const [tab, setTab] = useState(() => (careerId === null && searchParams.get("tab") === DOCUMENTS_TAB ? DOCUMENTS_TAB : OPTIONS_TAB))
  const tabAddress = (value: string): string => {
    const address = new URLSearchParams(searchParams.toString())
    address.set("tab", value)
    return `${paths.coordination.careerProject}?${address.toString()}`
  }
  const [uploadOpen, setUploadOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [proposeOpen, setProposeOpen] = useState(false)
  const queryClient = useQueryClient()
  const proposes = careerId === null
  const bankQuery = useQuery({ queryKey: optionBankKeys.bank(careerId), queryFn: () => getOptionBank(careerId), enabled: proposes && proposeOpen })
  const scope = useQuery(coordinatorCareerQuery(careerId))
  const query = useQuery({ ...scheduledSubjectsQuery(careerId), enabled: typeof scope.data === "string" })
  const data = query.data ?? null
  const loadError = queryErrorMessage(scope, LOAD_ERROR) ?? queryErrorMessage(query, LOAD_ERROR)

  useEffect(() => {
    if (scope.data === null) router.replace(paths.dashboard)
  }, [scope.data, router])

  const load = (): Promise<void> => Promise.all([scope.refetch(), query.refetch()]).then(() => undefined)

  const shownTab = searchParams.get("tab")
  useEffect(() => {
    if (careerId === null && shownTab !== OPTIONS_TAB && shownTab !== DOCUMENTS_TAB) router.replace(tabAddress(tab))
  })

  const changeTab = (value: string): void => {
    setTab(value)
    router.replace(tabAddress(value))
  }

  const documents = tab === DOCUMENTS_TAB
  const profileLock = data?.career.profile_lock_reason ?? null
  const loading = !data && !loadError
  const title = documents ? "Documentos de apoyo" : careerId && data ? `Proyecto de ${data.career.name}` : careerId ? PAGE_TITLE : BANK_TITLE
  const bank = loadError ? (
    <LoadErrorState message={loadError} onRetry={() => void load()} />
  ) : data ? (
    <div data-tour="option-bank">
      <OptionBankPanel careerId={careerId} lockReason={profileLock} addOpen={addOpen} onAddOpenChange={setAddOpen} />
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
      actionsSkeleton={loading ? (proposes ? ["w-44", "w-36"] : ["w-36"]) : []}
      banner={profileLock && !documents ? <ProcessLockAlert banner message={profileLock} hideAction /> : null}
      actions={
        documents ? (
          <Button type="button" onClick={() => setUploadOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Subir documento
          </Button>
        ) : data && !profileLock ? (
          <>
            {proposes ? (
              <Button type="button" variant="outline" onClick={() => setProposeOpen(true)}>
                <Sparkles data-icon="inline-start" aria-hidden="true" />
                Proponer con IA
              </Button>
            ) : null}
            <Button type="button" onClick={() => setAddOpen(true)}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Nuevo grupo
            </Button>
          </>
        ) : null
      }
    >
      {adminCareer ? <AdminCareerTabs careerCode={adminCareer.code} current="project" /> : null}
      {proposes && data && !profileLock ? (
        <OptionBankProposalDialog
          open={proposeOpen}
          onOpenChange={setProposeOpen}
          targets={bankQuery.data?.targets ?? []}
          subjects={bankQuery.data?.subjects ?? []}
          onAdded={() => void queryClient.invalidateQueries({ queryKey: optionBankKeys.bank(careerId) })}
        />
      ) : null}
      {careerId ? (
        bank
      ) : (
        <Tabs value={tab} onValueChange={changeTab} className="gap-4">
          {loading ? (
            <TabsSkeleton />
          ) : (
            <TabsList className="justify-start" aria-label="Vistas del proyecto de carrera">
              <TabsTrigger value={OPTIONS_TAB} className="flex-none gap-2 px-3">
                <ListChecks aria-hidden="true" />
                Banco de opciones
              </TabsTrigger>
              <TabsTrigger value={DOCUMENTS_TAB} className="flex-none gap-2 px-3">
                <FileText aria-hidden="true" />
                Documentos de apoyo
              </TabsTrigger>
            </TabsList>
          )}
          <TabsContent value={OPTIONS_TAB} className="flex flex-col gap-4">
            {bank}
          </TabsContent>
          <TabsContent value={DOCUMENTS_TAB} className="flex flex-col gap-4">
            <SupportDocumentsPanel manages uploadOpen={uploadOpen} onUploadOpenChange={setUploadOpen} />
          </TabsContent>
        </Tabs>
      )}
    </PageFrame>
  )
}
