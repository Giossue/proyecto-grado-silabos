"use client"

import { ArrowLeft, Eye, Pencil, RotateCcw } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { isCancelledError, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import type { SyllabusField } from "@/api/syllabi"
import { getTemplate, getTemplateForm, previewTemplateForm } from "@/api/template"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { TemplateBuilderLoadingSkeleton } from "@/components/domain/loading/TemplateBuilderLoadingSkeleton"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { ReloadDialog } from "@/components/domain/ReloadDialog"
import { templateEditorState } from "@/state/templateEditor"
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
import type { TemplatePage } from "@/lib/templatePages"
import { decidedForm, ruleHolds, systemRule } from "@silabos/shared/lib/systemRules"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { formQuestions, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { errorMessage, failedQuery } from "@/lib/queryClient"
import { cn } from "@/lib/utils"
import { adminTemplateQuery, templateKeys } from "@/queries/template"

const TemplateFormBuilder = lazy(() => import("@/components/domain/configuration/TemplateFormBuilder").then((module) => ({ default: module.TemplateFormBuilder })))
const SyllabusTeacherForm = lazy(() => import("@/components/domain/syllabus/SyllabusTeacherForm").then((module) => ({ default: module.SyllabusTeacherForm })))

const SHEET_WIDTH = 794
const BRANCHES = [{ value: "si", label: "Se cumple" }, { value: "no", label: "No se cumple" }]

type TeacherRule = { clave: string; nombre: string; holds: boolean }

const teacherRules = (form: TemplateForm, chosen: Record<string, boolean>, samples: Record<string, string>): TeacherRule[] =>
  formQuestions(form).flatMap(({ question }) => {
    const rule = systemRule(question)
    return rule ? [{ clave: question.clave, nombre: question.nombre, holds: chosen[question.clave] ?? ruleHolds(rule, samples) }] : []
  })

const pageTitle = (teacherView: boolean, formatView: boolean): string => (teacherView ? "Vista previa" : formatView ? "Formato de sílabo" : "Plantilla de sílabo")

const PREVIEW_WIDTH = "mx-auto w-full max-w-screen-2xl"

const PAGE_OF: Record<TemplateChoice, TemplatePage> = {
  formulario: "formulario",
  documento: "documento",
  docente: "vista-docente",
  formato: "formato",
}

export default function AdminTemplatePage() {
  const router = useRouter()
  const pathname = usePathname()
  const current = pathname.split("/")[3] ?? ""
  const queryClient = useQueryClient()
  const query = useQuery(adminTemplateQuery())
  const payload = query.data ?? null
  const loading = query.data === undefined && !failedQuery(query)
  const loadError = query.data === undefined && failedQuery(query) ? errorMessage(query.error, "No se pudo cargar la plantilla") : null
  const [actionError, setActionError] = useState<string | null>(null)
  const template = payload?.template ?? null
  const [tried, setTried] = useState<Record<string, DocumentNode>>({})
  const [branches, setBranches] = useState<Record<string, boolean>>({})
  const [teacherSection, setTeacherSection] = useState("")
  const [unsaved, setUnsaved] = useState(false)
  const editRequested = current === "formulario" || current === "documento"
  const editing = editRequested && Boolean(template) && (!payload?.processLock || unsaved)
  const shown = editing ? null : current === "vista-docente" ? "docente" : current === "formato" ? "formato" : null
  const editsDocument = current === "documento"
  const formatView = shown === "formato"
  const teacherView = shown === "docente"
  const cards = useRef<TemplateFormBuilderHandle>(null)
  const previewing = teacherView && !editing
  useEffect(() => {
    if (!previewing) return
    templateEditorState.setOpen(true)
    return () => templateEditorState.setOpen(false)
  }, [previewing])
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
    if (editRequested && payload?.processLock && !unsaved) router.replace(paths.admin.template, { scroll: false })
  }, [editRequested, payload?.processLock, unsaved, router])

  const open = (choice: TemplateChoice): void => router.replace(paths.admin.templateSection(PAGE_OF[choice]), { scroll: false })
  const goHome = useCallback((to?: string): void => {
    router.replace(typeof to === "string" ? to : paths.admin.template, { scroll: false })
    setUnsaved(false)
    setTried({})
    setBranches({})
  }, [router])

  const templateId = template?.id ?? ""
  const samples = Object.fromEntries((payload?.variables ?? []).map((variable) => [variable.key, variable.sample]))
  const teacherKey: QueryKey = ["template", "teacher-view", templateId, teacherView]
  const teacherForm = useQuery({
    queryKey: [...teacherKey, branches],
    enabled: teacherView && templateId !== "",
    queryFn: async () => {
      const form = (await getTemplateForm(templateId)).formulario
      const rules = teacherRules(form, branches, samples)
      const shown = rules.length ? decidedForm(form, Object.fromEntries(rules.map((rule) => [rule.clave, rule.holds]))) : form
      return { sections: (await previewTemplateForm(templateId, shown)).sections, rules }
    },
    placeholderData: (previous, previousQuery) => (previousQuery && JSON.stringify(previousQuery.queryKey.slice(0, -1)) === JSON.stringify(teacherKey) ? previous : undefined),
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const shownRules = teacherForm.data?.rules ?? []
  const chooseBranch = (clave: string, holds: boolean): void => setBranches((current) => ({ ...current, [clave]: holds }))
  const teacherSections = teacherForm.data?.sections.map((section) => ({ ...section, fields: section.fields.map((field) => (Object.hasOwn(tried, field.id) ? { ...field, value: tried[field.id]! } : field)) }))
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

  const draftToggle = (
    <Button type="button" variant="outline" data-tour="template-teacher-view" data-draft-teacher-view onClick={() => cards.current?.leave(paths.admin.templateSection(PAGE_OF.docente))}>
      <Eye data-icon="inline-start" aria-hidden="true" />
      <span>Ver como docente</span>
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

  const teacherDescription = "Así verá el formulario el docente. Lo que escriba aquí no se guarda"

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
          {editing ? (
            <Alert>
              <AlertDescription>Vista de prueba del borrador sin guardar: así verá el formulario el docente. Lo que escriba aquí no se guarda</AlertDescription>
            </Alert>
          ) : null}
          {shownRules.length ? (
            <section aria-label="Preguntas que responde el sistema" className="flex flex-col gap-3 rounded-lg border bg-card p-4" data-teacher-rules>
              <div className="flex flex-col gap-1">
                <h2 className="text-sm font-medium">Preguntas que responde el sistema</h2>
                <p className="text-sm text-muted-foreground">Elija qué caso ver en esta vista de prueba</p>
              </div>
              <ul className="flex flex-col gap-3">
                {shownRules.map((rule) => (
                  <li key={rule.clave} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between" data-teacher-rule={rule.clave}>
                    <span className="text-sm">{rule.nombre}</span>
                    <ChoiceGroup label={`Caso de «${rule.nombre}»`} value={(branches[rule.clave] ?? rule.holds) ? "si" : "no"} options={BRANCHES} onValueChange={(value) => chooseBranch(rule.clave, value === "si")} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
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
        <PageFrame title={pageTitle(teacherView, formatView)} size={teacherView ? "full" : "wide"} className={teacherView ? PREVIEW_WIDTH : undefined} headerWidth={formatView ? SHEET_WIDTH : undefined} description={teacherView ? teacherDescription : undefined} loading>
          {formatView ? <LoadingSkeleton variant="template" /> : teacherView ? <LoadingSkeleton variant="syllabus" /> : <TemplateHomeSkeleton />}
        </PageFrame>
      ) : loadError ? (
        <PageFrame title="Plantilla de sílabo">
          <LoadErrorState message={loadError} onRetry={retry} />
        </PageFrame>
      ) : template ? (
        <PageFrame
          title={editing ? "Plantilla de sílabo" : pageTitle(teacherView, formatView)}
          size={teacherView && !editing ? "full" : "wide"}
          headerWidth={formatView ? SHEET_WIDTH : undefined}
          description={teacherView && !editing ? teacherDescription : undefined}
          headerClass={editing ? "hidden" : undefined}
          className={editing ? "max-w-none" : previewing ? PREVIEW_WIDTH : undefined}
          banner={editing ? undefined : banner}
          actions={
            previewing || formatView ? (
              <Button type="button" variant="outline" disabled={Boolean(payload?.processLock)} data-template-edit onClick={() => open(previewing ? "formulario" : "documento")}>
                <Pencil data-icon="inline-start" aria-hidden="true" />
                <span>{previewing ? "Editar formulario" : "Editar documento"}</span>
              </Button>
            ) : undefined
          }
          eyebrow={
            !editing && (teacherView || formatView) ? (
              <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => goHome()}>
                <ArrowLeft aria-hidden="true" />
                Volver a la plantilla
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
