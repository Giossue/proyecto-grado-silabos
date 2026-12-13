"use client"

import { ArrowLeft, Eye, Pencil, RotateCcw } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { isCancelledError, useQuery, useQueryClient } from "@tanstack/react-query"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import type { SyllabusField } from "@/api/syllabi"
import { getTemplate, getTemplateForm, previewTemplateForm } from "@/api/template"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { TemplateBuilderLoadingSkeleton } from "@/components/domain/loading/TemplateBuilderLoadingSkeleton"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { ReloadDialog } from "@/components/domain/ReloadDialog"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { TemplateDocumentPdf } from "@/components/domain/configuration/TemplateDocumentPdf"
import type { TemplateFormBuilderHandle } from "@/components/domain/configuration/TemplateFormBuilder"
import { TemplateHome, TemplateHomeSkeleton, type TemplateChoice } from "@/components/domain/configuration/TemplateHome"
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

const TemplateFormBuilder = lazy(() => import("@/components/domain/configuration/TemplateFormBuilder").then((module) => ({ default: module.TemplateFormBuilder })))
const SyllabusTeacherForm = lazy(() => import("@/components/domain/syllabus/SyllabusTeacherForm").then((module) => ({ default: module.SyllabusTeacherForm })))

const SHEET_WIDTH = 794

const EDIT_PARAM = "editar"
const VIEW_PARAM = "parte"
const SHOW_PARAM = "ver"
const ADDRESS: Record<TemplateChoice, string> = {
  formulario: `${EDIT_PARAM}=1`,
  documento: `${EDIT_PARAM}=1&${VIEW_PARAM}=documento`,
  docente: `${SHOW_PARAM}=docente`,
  formato: `${SHOW_PARAM}=formato`,
}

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
  const [draftAsTeacher, setDraftAsTeacher] = useState(false)
  const [tried, setTried] = useState<Record<string, DocumentNode>>({})
  const [teacherSection, setTeacherSection] = useState("")
  const [unsaved, setUnsaved] = useState(false)
  const editRequested = searchParams.get(EDIT_PARAM) === "1"
  const editing = editRequested && Boolean(template) && (!payload?.processLock || unsaved)
  const shown = editing ? null : searchParams.get(SHOW_PARAM)
  const editsDocument = searchParams.get(VIEW_PARAM) === "documento"
  const formatView = shown === "formato"
  const teacherView = editing ? draftAsTeacher : shown === "docente"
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

  const open = (choice: TemplateChoice): void => router.replace(`${pathname}?${ADDRESS[choice]}`, { scroll: false })
  const goHome = useCallback((): void => {
    router.replace(pathname, { scroll: false })
    setUnsaved(false)
    setDraftAsTeacher(false)
    setTried({})
  }, [pathname, router])

  const toggleDraftAsTeacher = (): void => {
    setDraftAsTeacher(!draftAsTeacher)
    setTried({})
  }
  const templateId = template?.id ?? ""
  const teacherForm = useQuery({
    queryKey: ["template", "teacher-view", templateId, editing, teacherView],
    enabled: teacherView && templateId !== "",
    queryFn: async () => {
      const form = (editing ? cards.current?.form() : undefined) ?? (await getTemplateForm(templateId)).formulario
      return (await previewTemplateForm(templateId, form)).sections
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const teacherSections = teacherForm.data?.map((section) => ({ ...section, fields: section.fields.map((field) => (Object.hasOwn(tried, field.id) ? { ...field, value: tried[field.id]! } : field)) }))
  const teacherError = teacherForm.isError ? errorMessage(teacherForm.error, "No se pudo armar la vista del docente") : null
  const tryValue = (field: SyllabusField, value: DocumentNode): void => setTried((current) => ({ ...current, [field.id]: value }))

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
  const DraftToggleIcon = draftAsTeacher ? Pencil : Eye
  const draftToggle = (
    <Button type="button" variant="outline" data-tour="template-teacher-view" data-draft-teacher-view onClick={toggleDraftAsTeacher}>
      <DraftToggleIcon data-icon="inline-start" aria-hidden="true" />
      <span>{draftAsTeacher ? "Volver a editar" : "Ver como docente"}</span>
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
            message="Al reanudar el proceso se pide confirmar y solo cambian los sílabos con respuestas afectadas: pierden lo que el formulario nuevo ya no acepta y los enviados o aprobados vuelven a borrador, con su historial"
            hideAction
          />
        ) : null}
        {lockNotice}
      </>
    ) : undefined

  const teacherContent = teacherView ? (
    <div className={cn("mx-auto flex w-full max-w-screen-2xl flex-col gap-6", editing && "[--hours-top:5rem]")}>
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
          <Suspense fallback={<LoadingSkeleton variant="syllabus" />}>
            <SyllabusTeacherForm sections={teacherSections} active={teacherSection} onActiveChange={setTeacherSection} onValueChange={tryValue} />
          </Suspense>
        </>
      )}
    </div>
  ) : null

  return (
    <>
      {loading && editRequested ? (
        <PageFrame title="Plantilla de sílabo" size="wide" headerClass="hidden" className="max-w-none">
          <TemplateBuilderLoadingSkeleton document={editsDocument} />
        </PageFrame>
      ) : loading ? (
        <PageFrame title="Plantilla de sílabo" size="wide" headerWidth={formatView ? SHEET_WIDTH : undefined} loading>
          {formatView ? <LoadingSkeleton variant="template" /> : teacherView ? <LoadingSkeleton variant="syllabus" /> : <TemplateHomeSkeleton />}
        </PageFrame>
      ) : loadError ? (
        <PageFrame title="Plantilla de sílabo">
          <LoadErrorState message={loadError} onRetry={retry} />
        </PageFrame>
      ) : template ? (
        <PageFrame
          title="Plantilla de sílabo"
          size="wide"
          headerWidth={formatView ? SHEET_WIDTH : undefined}
          headerClass={editing ? "hidden" : undefined}
          className={editing ? "max-w-none" : undefined}
          banner={editing ? undefined : banner}
          eyebrow={
            !editing && (teacherView || formatView) ? (
              <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={goHome}>
                <ArrowLeft aria-hidden="true" />
                Volver
              </Button>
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
            <Suspense fallback={<TemplateBuilderLoadingSkeleton document={editsDocument} />}>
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
                onLeave={goHome}
                view={editsDocument ? "documento" : "formulario"}
                teacherAction={draftToggle}
                notice={lockNotice}
                replacement={teacherContent ?? undefined}
              />
            </Suspense>
          ) : teacherView ? (
            teacherContent
          ) : formatView ? (
            <div role="region" aria-label="Documento de la plantilla" className="mx-auto" style={{ width: `${SHEET_WIDTH}px`, maxWidth: "100%" }} data-template-view>
              <TemplateDocumentPdf templateId={template.id} />
            </div>
          ) : (
            <TemplateHome locked={Boolean(payload?.processLock)} onChoose={open} />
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
