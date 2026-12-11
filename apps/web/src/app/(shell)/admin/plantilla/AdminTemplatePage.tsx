"use client"

import { Eye, FileText, Pencil, RotateCcw } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { isCancelledError, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { getTemplate, getTemplateTeacherPreview, previewTemplateDraft } from "@/api/template"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { TemplateBuilderLoadingSkeleton } from "@/components/domain/loading/TemplateBuilderLoadingSkeleton"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { ReloadDialog } from "@/components/domain/ReloadDialog"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { TemplateDocumentPdf } from "@/components/domain/configuration/TemplateDocumentPdf"
import { TemplateFormBuilder, type BuilderView, type TemplateFormBuilderHandle } from "@/components/domain/configuration/TemplateFormBuilder"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { useLeaveGuard } from "@/components/domain/syllabus/useLeaveGuard"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { useDiscardConfirmation } from "@/composables/useDiscardConfirmation"
import { useReloadKey } from "@/composables/useReloadKey"
import { reloadPage } from "@/lib/reloadPage"
import { paths } from "@/lib/routes"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { errorMessage, failedQuery } from "@/lib/queryClient"
import { cn } from "@/lib/utils"
import { adminTemplateQuery, templateKeys } from "@/queries/template"

const SHEET_WIDTH = 794

const EDIT_PARAM = "editar"
const VIEW_PARAM = "parte"

export default function AdminTemplatePage() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const query = useQuery(adminTemplateQuery())
  const payload = query.data ?? null
  const loading = query.data === undefined && !failedQuery(query)
  const loadError = query.data === undefined && failedQuery(query) ? errorMessage(query.error, "No se pudo cargar la plantilla") : null
  const [actionError, setActionError] = useState<string | null>(null)
  const template = payload?.template ?? null
  const [teacherView, setTeacherView] = useState(false)
  const [teacherSections, setTeacherSections] = useState<SyllabusDetail["sections"] | null>(null)
  const [teacherError, setTeacherError] = useState<string | null>(null)
  const [teacherSection, setTeacherSection] = useState("")
  const [unsaved, setUnsaved] = useState(false)
  const editRequested = searchParams.get(EDIT_PARAM) === "1"
  const editing = editRequested && Boolean(template) && (!payload?.processLock || unsaved)
  const cards = useRef<TemplateFormBuilderHandle>(null)
  const unsavedRef = useRef(false)
  const { open: discardOpen, ask: askToDiscard, decide: decideDiscard } = useDiscardConfirmation()

  const [reloadAsked, setReloadAsked] = useState(false)
  const reloadOnceSaved = useRef(false)

  useEffect(() => {
    unsavedRef.current = unsaved
    if (!unsaved && reloadOnceSaved.current) reloadPage()
  }, [unsaved])

  useReloadKey(() => {
    if (unsavedRef.current) setReloadAsked(true)
    return unsavedRef.current
  })

  const keepEditing = (): void => {
    reloadOnceSaved.current = false
    setReloadAsked(false)
  }
  const reloadUnsaved = (): void => {
    unsavedRef.current = false
    reloadPage()
  }
  const saveAndReload = (): void => {
    reloadOnceSaved.current = true
    setReloadAsked(false)
    cards.current?.save()
  }

  useEffect(() => {
    if (query.data === null) router.replace(paths.dashboard)
  }, [query.data, router])

  const retry = (): void => {
    void query.refetch()
  }

  const reloadFromMutation = useCallback((): void => {
    const queryKey = templateKeys.current()
    void queryClient.cancelQueries({ queryKey, exact: true })
    queryClient.fetchQuery({ queryKey, queryFn: getTemplate, staleTime: 0 }).catch((reason: unknown) => {
      if (!isCancelledError(reason)) setActionError(errorMessage(reason, "No se pudo cargar la plantilla"))
    })
  }, [queryClient])

  useEffect(() => {
    if (editRequested && payload?.processLock && !unsaved) router.replace(pathname, { scroll: false })
  }, [editRequested, payload?.processLock, unsaved, pathname, router])

  const openCards = (): void => {
    router.replace(`${pathname}?${EDIT_PARAM}=1`, { scroll: false })
    setTeacherView(false)
  }
  const showView = (view: BuilderView): void => router.replace(`${pathname}?${EDIT_PARAM}=1${view === "documento" ? `&${VIEW_PARAM}=${view}` : ""}`, { scroll: false })
  const closeCards = useCallback((): void => {
    router.replace(pathname, { scroll: false })
    setUnsaved(false)
    setTeacherView(false)
  }, [pathname, router])

  const toggleTeacherView = async (): Promise<void> => {
    const next = !teacherView
    setTeacherView(next)
    if (!next || !template) return
    setTeacherSections(null)
    setTeacherError(null)
    try {
      const draft = editing ? cards.current?.payload() : undefined
      const sections = draft ? (await previewTemplateDraft(template.id, draft)).sections : (await getTemplateTeacherPreview(template.id)).sections
      setTeacherSections(sections)
    } catch (reason) {
      setTeacherError(reason instanceof ApiError ? reason.message : "No se pudo armar la vista del docente")
    }
  }

  const tryValue = (field: SyllabusField, value: DocumentNode): void => {
    setTeacherSections((current) => (current ?? []).map((section) => ({ ...section, fields: section.fields.map((item) => (item.id === field.id ? { ...item, value } : item)) })))
  }

  useLeaveGuard({
    needed: () => unsavedRef.current,
    confirm: askToDiscard,
    navigate: (href) => router.push(href),
  })

  useEffect(() => {
    const changed = (): void => reloadFromMutation()
    const warnBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (!unsavedRef.current) return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("silabos:template-changed", changed)
    window.addEventListener("beforeunload", warnBeforeUnload)
    return () => {
      window.removeEventListener("silabos:template-changed", changed)
      window.removeEventListener("beforeunload", warnBeforeUnload)
    }
  }, [reloadFromMutation])

  // El texto dice qué hace el botón; por eso no lleva aria-pressed, que exige un nombre fijo.
  const TeacherToggleIcon = !teacherView ? Eye : editing ? Pencil : FileText
  const teacherToggle = (
    <Button
      type="button"
      variant="outline"
      size={editing ? "sm" : "default"}
      data-tour="template-teacher-view"
      data-draft-teacher-view={editing || undefined}
      onClick={() => void toggleTeacherView()}
    >
      <TeacherToggleIcon data-icon="inline-start" aria-hidden="true" />
      <span>{!teacherView ? "Ver como docente" : editing ? "Volver a editar" : "Volver a la plantilla"}</span>
    </Button>
  )

  const lockNotice = payload?.processLock ? <ProcessLockAlert banner lock={payload.processLockDetail} /> : undefined
  const banner =
    payload?.templateChangedDuringPause || payload?.processLock ? (
      <>
        {payload?.templateChangedDuringPause ? (
          <ProcessLockAlert
            banner
            icon={RotateCcw}
            title="Plantilla modificada durante la pausa"
            message="Al reanudar el proceso, los sílabos de este período se adaptan a la plantilla: se conserva lo escrito y los enviados o aprobados vuelven a borrador"
            hideAction
          />
        ) : null}
        {lockNotice}
      </>
    ) : undefined

  const teacherContent = teacherView ? (
    <div className={cn("mx-auto flex w-full max-w-4xl flex-col gap-6", editing && "[--hours-top:3rem]")}>
      {teacherError ? (
        <Alert variant="destructive">
          <AlertDescription>{teacherError}</AlertDescription>
        </Alert>
      ) : !teacherSections ? (
        <LoadingSkeleton variant="syllabus" />
      ) : (
        <>
          <Alert>
            <AlertDescription>
              {editing
                ? "Vista de prueba del borrador sin guardar: así verá el formulario el docente. Lo que escriba aquí no se guarda"
                : "Vista de prueba: así verá el formulario el docente. Lo que escriba aquí no se guarda"}
            </AlertDescription>
          </Alert>
          <SyllabusTeacherForm
            sections={teacherSections}
            active={teacherSection}
            onActiveChange={setTeacherSection}
            onValueChange={tryValue}
          />
        </>
      )}
    </div>
  ) : null

  return (
    <>
      {loading && editRequested ? (
        <PageFrame title="Plantilla de sílabo" size="wide" headerClass="hidden" className="max-w-none">
          <TemplateBuilderLoadingSkeleton document={searchParams.get(VIEW_PARAM) === "documento"} />
        </PageFrame>
      ) : loading ? (
        <PageFrame title="Plantilla de sílabo" size="wide" headerWidth={SHEET_WIDTH} loading actionsSkeleton={["w-44", "w-22"]}>
          <LoadingSkeleton variant="template" />
        </PageFrame>
      ) : loadError ? (
        <PageFrame title="Plantilla de sílabo">
          <LoadErrorState message={loadError} onRetry={retry} />
        </PageFrame>
      ) : template ? (
        <PageFrame
          title="Plantilla de sílabo"
          size="wide"
          headerWidth={SHEET_WIDTH}
          headerClass={editing ? "hidden" : undefined}
          className={editing ? "max-w-none" : undefined}
          banner={editing ? undefined : banner}
          actions={
            !editing ? (
              <>
                {teacherToggle}
                {!teacherView ? (
                  <Button type="button" data-tour="template-edit" disabled={Boolean(payload?.processLock)} onClick={openCards}>
                    <Pencil data-icon="inline-start" aria-hidden="true" />
                    Editar
                  </Button>
                ) : null}
              </>
            ) : undefined
          }
        >
          <div className="mx-auto flex flex-col gap-4 empty:hidden" style={{ width: `${SHEET_WIDTH}px`, maxWidth: "100%" }}>
            {actionError ? (
              <Alert variant="destructive">
                <AlertDescription>{actionError}</AlertDescription>
              </Alert>
            ) : null}
          </div>

          {editing ? (
            <TemplateFormBuilder
              ref={cards}
              template={template}
              loadedAt={query.dataUpdatedAt}
              processLock={payload?.processLock}
              logos={payload?.logos}
              variables={payload?.variables}
              presets={payload?.presets}
              onChanged={reloadFromMutation}
              onDirty={setUnsaved}
              onLeave={closeCards}
              startView={searchParams.get(VIEW_PARAM) === "documento" ? "documento" : "formulario"}
              onView={showView}
              teacherAction={teacherToggle}
              notice={lockNotice}
              replacement={teacherContent ?? undefined}
            />
          ) : teacherView ? (
            teacherContent
          ) : (
            <div role="region" aria-label="Documento de la plantilla" className="mx-auto" style={{ width: `${SHEET_WIDTH}px`, maxWidth: "100%" }} data-template-view>
              <TemplateDocumentPdf templateId={template.id} />
            </div>
          )}
          <ReloadDialog open={reloadAsked} onCancel={keepEditing} onDiscard={reloadUnsaved} onSave={saveAndReload} />
          <UnsavedChangesDialog
            open={discardOpen}
            title="Hay cambios sin guardar"
            description="Los cambios de la plantilla no se guardaron. Si sale, los perderá"
            discardLabel="Salir y descartar cambios"
            onContinue={() => decideDiscard(false)}
            onDiscard={() => decideDiscard(true)}
            onOpenChange={(open) => {
              if (!open) decideDiscard(false)
            }}
          />
        </PageFrame>
      ) : null}
    </>
  )
}
