"use client"

import { PauseBlockZone } from "@/components/domain/PauseBlockZone"
import { SupportDocumentsButton } from "@/components/domain/academic/SupportDocumentsButton"
import { ArrowLeft, Copy, Eye, FileSignature, FileText, Send } from "lucide-react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { ApiError } from "@/api/client"
import {
  copyTeacherSyllabus,
  getTeacherSigningStatement,
  getTeacherSyllabusPdf,
  saveTeacherAnswer,
  saveTeacherDeliveryDate,
  startTeacherSyllabus,
  submitTeacherSyllabus,
  validateTeacherSyllabus,
  type SyllabusDetail,
  type SyllabusField,
} from "@/api/syllabi"
import { TeacherAssistant, TeacherAssistantButton } from "@/components/domain/ai/TeacherAssistant"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { ReviewCommentNotice } from "@/components/domain/syllabus/ReviewCommentNotice"
import type { TeacherComment } from "@/lib/reviewComments"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { SyllabusDocumentPreview } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { isSyllabusPreview } from "@/components/domain/syllabus/syllabusPreview"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { OptionBankProvider } from "@/components/domain/syllabus/OptionBankContext"
import { isFieldEmpty, SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { useLeaveGuard } from "@/components/domain/syllabus/useLeaveGuard"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useDiscardConfirmation } from "@/composables/useDiscardConfirmation"
import { attemptKey } from "@/lib/attemptKey"
import { afterDialogExit, useShownWhileClosing } from "@/lib/dialogExit"
import { sheetPixels } from "@/lib/documentLayout"
import { goBack } from "@/lib/goBack"
import { openRevisionPdf } from "@/lib/openPdf"
import { answerOf } from "@/lib/questionAnswers"
import { paths } from "@/lib/routes"
import { isTeacherField, teacherFormFields } from "@/lib/syllabusForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { toast } from "@/lib/toast"
import { handleUnauthorized } from "@/lib/unauthorized"
import { teacherKeys, teacherSyllabusQuery } from "@/queries/teacher"
import { assistantRefused, teacherAssistantKeys, teacherAssistantQuery } from "@/queries/teacherAssistant"
import { scrollBehavior } from "@/lib/motion"

type ValidationResult = { field_id: string | null; code: string; severity: string; message: string }
type CopySource = { id: string; parallel: string }

const PAUSED_MESSAGE = "El proceso de sílabos está en pausa. Podrá seguir editando cuando se reanude"
const EDITABLE_STATES = ["borrador", "correccion_solicitada"]
const NO_ACCESS_MESSAGE = "No tiene acceso a este sílabo: puede que ya no esté a su cargo"
const NO_RESULTS: ValidationResult[] = []

function useTracked<T>(initial: T): [T, (value: T) => void, { readonly current: T }] {
  const [value, setValue] = useState(initial)
  const ref = useRef(initial)
  const set = useCallback((next: T): void => {
    ref.current = next
    setValue(next)
  }, [])

  return [value, set, ref]
}

const NO_OPTION_BANK: NonNullable<SyllabusDetail["option_bank"]> = []

const blockReasonOf = (syllabus: SyllabusDetail | null, local: string | null): string | null =>
  local ?? (syllabus?.editable === false ? (syllabus.edit_block_reason ?? "El sílabo no admite cambios en este momento") : null)

const startedOf = (syllabus: SyllabusDetail | null): boolean => syllabus !== null && (syllabus.state !== "sin_iniciar" || syllabus.iniciado_en !== null)

const editableOf = (syllabus: SyllabusDetail | null): boolean =>
  EDITABLE_STATES.includes(syllabus?.state ?? "") || (syllabus?.state === "sin_iniciar" && startedOf(syllabus))

const canEditOf = (syllabus: SyllabusDetail | null, local: string | null): boolean => editableOf(syllabus) && blockReasonOf(syllabus, local) === null

const canStartOf = (syllabus: SyllabusDetail | null, local: string | null): boolean =>
  syllabus?.state === "sin_iniciar" && !startedOf(syllabus) && blockReasonOf(syllabus, local) === null

const fieldsOf = (syllabus: SyllabusDetail | null): SyllabusField[] => (syllabus?.sections ?? []).flatMap((section) => section.fields)

const withField = (syllabus: SyllabusDetail, fieldId: string, patch: Partial<SyllabusField>): SyllabusDetail => ({
  ...syllabus,
  sections: syllabus.sections.map((section) =>
    section.fields.some((field) => field.id === fieldId)
      ? { ...section, fields: section.fields.map((field) => (field.id === fieldId ? { ...field, ...patch } : field)) }
      : section,
  ),
})

const stable = (value: unknown): string =>
  JSON.stringify(value ?? null, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right))) : item,
  )

const savedAnswersOf = (syllabus: SyllabusDetail): Map<string, string> => new Map(fieldsOf(syllabus).map((field) => [field.id, stable(answerOf(field))]))

const withUnsaved = (fresh: SyllabusDetail, local: SyllabusDetail, saved: ReadonlyMap<string, string>, fieldIds: string[]): SyllabusDetail | null =>
  fieldIds.reduce<SyllabusDetail | null>((merged, fieldId) => {
    const mine = fieldsOf(local).find((field) => field.id === fieldId)
    const theirs = fieldsOf(fresh).find((field) => field.id === fieldId)
    if (!merged || !mine || !theirs || saved.get(fieldId) !== stable(answerOf(theirs)) || stable(mine.template) !== stable(theirs.template)) return null

    return withField(merged, fieldId, { value: mine.value })
  }, fresh)

/** La fecha de entrega del punto 12 no es un campo de la plantilla: su aviso se muestra junto a su calendario. */
const DELIVERY_FIELD = "fecha_entrega"
const withDeliveryField = (results: ValidationResult[]): ValidationResult[] =>
  results.map((result) => (result.code === "fecha_entrega_faltante" ? { ...result, field_id: DELIVERY_FIELD } : result))

const blockingOf = (results: ValidationResult[]): ValidationResult[] => {
  const seen = new Set<string>()

  return results
    .filter((result) => result.severity === "error")
    .filter((result) => {
      const key = `${result.field_id ?? ""}|${result.message}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

const missingTitle = (count: number): string => (count === 1 ? "Falta 1 cosa por completar" : `Faltan ${count} cosas por completar`)


const CHANGED_WHILE_SENDING = "El sílabo cambió. Revíselo y vuelva a enviarlo"

const SECTION_PARAM = "seccion"

const PREVIEW_LOADING = (
  <div className="flex min-h-[50dvh] items-center justify-center text-muted-foreground" data-preview-loading>
    <Spinner className="size-10" />
  </div>
)

const keepInAddress = (sectionId: string): void => {
  const address = new URL(window.location.href)
  address.searchParams.set(SECTION_PARAM, sectionId)
  window.history.replaceState(null, "", address)
}

const isSignatureFailure = (reason: unknown): boolean =>
  reason instanceof ApiError ? Object.keys(reason.errors).some((key) => key === "signature" || key.startsWith("signature")) : true

export default function TeacherSyllabusDetailPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const syllabusId = String(useParams<{ syllabus: string }>().syllabus)
  const { open: discardOpen, ask: askToDiscard, decide: decideDiscard } = useDiscardConfirmation()
  const [syllabus, setSyllabus, syllabusRef] = useTracked<SyllabusDetail | null>(null)
  const [localBlockReason, setLocalBlockReason, localBlockRef] = useTracked<string | null>(null)
  const [conflict, setConflict, conflictRef] = useTracked(false)
  const [previewing, setPreviewing] = useState(false)
  const [savingPreview, setSavingPreview] = useState(false)
  const [openingPdf, setOpeningPdf] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [validationResults, setValidationResults] = useState<ValidationResult[]>(NO_RESULTS)
  const [processingAction, setProcessingAction] = useState(false)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [copySource, setCopySource] = useState<CopySource | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [saveStatus, setSaveStatus] = useState<Record<string, "saving" | "saved">>({})
  const [editedHere, setEditedHere] = useState(false)
  const [editedKeys, setEditedKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [assistantOpen, setAssistantOpen] = useState(false)
  const assistantButton = useRef<HTMLButtonElement>(null)
  const requestedSectionId = useSearchParams().get(SECTION_PARAM)
  const [chosenSectionId, setChosenSectionId] = useState(requestedSectionId)
  const [previewHint] = useState(() => isSyllabusPreview(syllabusId))
  const [submitKey] = useState(attemptKey)
  const shownCopySource = useShownWhileClosing(copySource)
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const dirtyFields = useRef(new Set<string>())
  const queuedFields = useRef(new Set<string>())
  const recovered = useRef(false)
  const recoveries = useRef(0)
  const recoveriesBeforeSending = useRef(0)
  const savedAnswers = useRef<Map<string, string>>(new Map())
  const pendingSave = useRef<Promise<void>>(Promise.resolve())
  const inFlight = useRef(0)

  const editBlockReason = blockReasonOf(syllabus, localBlockReason)
  const canEdit = canEditOf(syllabus, localBlockReason)
  const showBlockReason = editBlockReason !== null && (localBlockReason !== null || syllabus?.edit_blocked_by_convocation !== true)
  const pausedEdit = editBlockReason !== null && ["sin_iniciar", "borrador", "correccion_solicitada"].includes(syllabus?.state ?? "")
  const showEditor = canEdit || pausedEdit
  const canStart = canStartOf(syllabus, localBlockReason)
  const allFields = fieldsOf(syllabus)
  const reviewComments = (syllabus?.review_comments ?? []).toSorted(
    (left, right) => new Date(right.commented_at).getTime() - new Date(left.commented_at).getTime(),
  )
  const latestStage = reviewComments[0]?.stage
  const anchoredSource = syllabus?.state === "correccion_solicitada" && latestStage === "coordinacion" ? reviewComments[0] : undefined
  const fieldComments: TeacherComment[] = (anchoredSource?.field_comments ?? []).map((comment, index) => ({
    ...comment,
    index,
    changed: comment.changed === true || editedKeys.has(comment.field_key),
  }))
  const submitNote =
    latestStage === undefined
      ? "El sílabo pasa a revisión. Asegúrese de que esté completo"
      : `El sílabo pasa a revisión. Asegúrese de haber hecho los arreglos que pidió ${latestStage === "biblioteca" ? "Biblioteca" : "Coordinación"}`
  const unchangedSinceCorrection = syllabus?.unchanged_since_correction === true && !editedHere
  const mustSign = syllabus?.state === "en_revision" && syllabus.review_stage === "docente"
  const submitLabel = mustSign ? "Firmar y finalizar" : "Enviar"
  const deliverySectionId = canEdit ? (syllabus?.fecha_entrega_seccion ?? undefined) : undefined
  const deliveryDateMissing = deliverySectionId !== undefined && !syllabus?.fecha_entrega
  const emptyParts = allFields.filter((field) => field.required && isTeacherField(field)).filter(isFieldEmpty).length + (deliveryDateMissing ? 1 : 0)
  const submitHint = emptyParts === 0 ? "" : emptyParts === 1 ? "Falta 1 campo por completar" : `Faltan ${emptyParts} campos por completar`
  const copySources = canEdit && (syllabus?.state === "borrador" || syllabus?.state === "sin_iniciar") ? (syllabus.copy_sources ?? []) : []
  const visibleSections = (syllabus?.sections ?? []).filter((section) => teacherFormFields(section.fields).length > 0 || section.id === deliverySectionId)
  const activeSectionId = visibleSections.find((section) => section.id === chosenSectionId)?.id ?? visibleSections[0]?.id ?? ""
  const documentHeaderWidth = !syllabus
    ? previewHint
      ? sheetPixels(null).landscape
      : undefined
    : startedOf(syllabus) && !showEditor
      ? sheetPixels(syllabus.presentation.document).landscape
      : undefined
  const loading = (!syllabus || canStart) && !error && !loadError
  const assistantQuery = useQuery({ ...teacherAssistantQuery(syllabusId), enabled: canEdit })
  const assistantChat = assistantRefused(assistantQuery.error) ? null : (assistantQuery.data ?? null)
  const assistantShown = canEdit && (assistantChat?.available === true || assistantOpen)
  const assistantSkeleton = assistantChat?.available === true ? ["w-32"] : []

  const fieldTargets = new Set([...allFields.map((field) => field.id), ...(deliverySectionId ? [DELIVERY_FIELD] : [])])
  const missingParts = blockingOf(validationResults).filter((result) => result.field_id !== null && fieldTargets.has(result.field_id))

  const hasUnsavedChanges = (): boolean => dirtyFields.current.size > 0
  const canEditNow = (): boolean => canEditOf(syllabusRef.current, localBlockRef.current)

  const applyValidation = (results: ValidationResult[]): void => {
    setValidationResults(withDeliveryField(results))
  }

  const clearFieldValidation = (fieldId: string): void => {
    setValidationResults((current) => (current.some((result) => result.field_id === fieldId) ? current.filter((result) => result.field_id !== fieldId) : current))
  }

  const openPdf = async (revisionId: string): Promise<void> => {
    setOpeningPdf(true)
    const failure = await openRevisionPdf(revisionId)
    setOpeningPdf(false)
    if (failure) toast.error(failure)
  }

  const showSyllabus = (next: SyllabusDetail): void => {
    savedAnswers.current = savedAnswersOf(next)
    setSyllabus(next)
  }

  const start = async (): Promise<void> => {
    if (!canStartOf(syllabusRef.current, localBlockRef.current)) return
    setError(null)
    try {
      showSyllabus((await startTeacherSyllabus(syllabusId)).syllabus)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        setLocalBlockReason(PAUSED_MESSAGE)
        return
      }
      setError(reason instanceof ApiError ? reason.message : "No se pudo iniciar el borrador")
    }
  }

  const applyLoaded = async (next: SyllabusDetail): Promise<void> => {
    showSyllabus(next)
    applyValidation(next.validation?.results ?? NO_RESULTS)
    setConflict(false)
    setError(null)
    setLoadError(null)
    if (canStartOf(next, localBlockRef.current)) await start()
  }

  const loadFailed = (reason: unknown): void => {
    if (reason instanceof ApiError && reason.status === 401) {
      router.replace(paths.login)
      return
    }
    if (reason instanceof ApiError && reason.status === 404) {
      router.replace(paths.teacher.syllabi)
      return
    }
    const message = reason instanceof ApiError && reason.status === 403 ? NO_ACCESS_MESSAGE : (reason instanceof ApiError && reason.message) || "No se pudo cargar el sílabo"
    if (syllabusRef.current) setError(message)
    else setLoadError(message)
  }

  const load = (): Promise<void> =>
    queryClient.fetchQuery({ ...teacherSyllabusQuery(syllabusId), staleTime: 0 })
      .then((response) => applyLoaded(response.syllabus))
      .catch(loadFailed)

  const keepUnsaved = async (): Promise<boolean> => {
    if (recovered.current) return false
    recovered.current = true
    try {
      const fresh = (await queryClient.fetchQuery({ ...teacherSyllabusQuery(syllabusId), staleTime: 0 })).syllabus
      const local = syllabusRef.current
      const unsaved = [...new Set([...dirtyFields.current, ...queuedFields.current])]
      const merged = local && canEditOf(fresh, localBlockRef.current) ? withUnsaved(fresh, local, savedAnswers.current, unsaved) : null
      if (!merged) return false
      recoveries.current += 1
      savedAnswers.current = savedAnswersOf(fresh)
      setSyllabus(merged)
      applyValidation(merged.validation?.results ?? NO_RESULTS)
      for (const fieldId of unsaved) saveField(fieldId)

      return true
    } catch {
      return false
    }
  }

  const handleSaveFailure = async (reason: unknown): Promise<void> => {
    if (reason instanceof ApiError && reason.status === 409 && (await keepUnsaved())) return
    setSaveFailed(true)
    if (reason instanceof ApiError && (reason.status === 401 || reason.status === 419)) {
      handleUnauthorized(router)
      setError("Su sesión caducó. Inicie sesión de nuevo para guardar los cambios pendientes")
      return
    }
    if (reason instanceof ApiError && reason.status === 409) {
      setConflict(true)
      setError("El borrador cambió en otra sesión. Recárguelo antes de continuar para evitar sobrescribir cambios")
      return
    }
    if (reason instanceof ApiError && reason.status === 403) {
      setLocalBlockReason(PAUSED_MESSAGE)
      return
    }
    setError(reason instanceof ApiError ? reason.message : "No se pudo guardar el cambio")
  }

  const queueSave = (markPending: () => void, operation: () => Promise<void>): void => {
    pendingSave.current = pendingSave.current.then(async () => {
      if (conflictRef.current || !canEditNow()) {
        markPending()
        return
      }
      try {
        await operation()
      } catch (reason) {
        markPending()
        await handleSaveFailure(reason)
      }
    })
  }

  const markSaveStatus = (fieldId: string, status: "saving" | "saved" | null): void => {
    setSaveStatus((current) => {
      if ((current[fieldId] ?? null) === status) return current
      const next = { ...current }
      if (status) next[fieldId] = status
      else delete next[fieldId]
      return next
    })
  }

  const saveField = (fieldId: string): void => {
    dirtyFields.current.delete(fieldId)
    const timer = saveTimers.current.get(fieldId)
    if (timer) clearTimeout(timer)
    saveTimers.current.delete(fieldId)
    queuedFields.current.add(fieldId)
    queueSave(
      () => {
        queuedFields.current.delete(fieldId)
        dirtyFields.current.add(fieldId)
        markSaveStatus(fieldId, null)
      },
      async () => {
        const current = syllabusRef.current
        if (!current) return
        const field = fieldsOf(current).find((candidate) => candidate.id === fieldId)
        const answer = field ? answerOf(field) : null
        inFlight.current += 1
        try {
          const saved = await saveTeacherAnswer(current.id, fieldId, current.version_bloqueo, answer)
          savedAnswers.current.set(fieldId, stable(answer))
          const latest = syllabusRef.current
          if (latest) setSyllabus({ ...latest, version_bloqueo: saved.version_bloqueo, state: saved.estado ?? latest.state })
          queuedFields.current.delete(fieldId)
          if (!dirtyFields.current.has(fieldId) && !queuedFields.current.has(fieldId)) markSaveStatus(fieldId, "saved")
          recovered.current = false
          if (!hasUnsavedChanges()) setSaveFailed(false)
        } finally {
          inFlight.current -= 1
        }
      },
    )
  }

  const chooseDeliveryDate = (date: string): void => {
    const current = syllabusRef.current
    if (!current || !canEditNow() || conflictRef.current || current.fecha_entrega === date) return
    setSyllabus({ ...current, fecha_entrega: date })
    setEditedHere(true)
    clearFieldValidation(DELIVERY_FIELD)
    markSaveStatus(DELIVERY_FIELD, "saving")
    queueSave(
      () => markSaveStatus(DELIVERY_FIELD, null),
      async () => {
        const latest = syllabusRef.current
        if (!latest) return
        inFlight.current += 1
        try {
          const saved = await saveTeacherDeliveryDate(latest.id, latest.version_bloqueo, date)
          const after = syllabusRef.current
          if (after) setSyllabus({ ...after, version_bloqueo: saved.version_bloqueo, state: saved.estado ?? after.state, fecha_entrega: saved.fecha_entrega })
          markSaveStatus(DELIVERY_FIELD, "saved")
        } finally {
          inFlight.current -= 1
        }
      },
    )
  }

  const scheduleSave = (fieldId: string): void => {
    if (!canEditNow() || conflictRef.current || !fieldsOf(syllabusRef.current).some((field) => field.id === fieldId)) return
    const previous = saveTimers.current.get(fieldId)
    if (previous) clearTimeout(previous)
    dirtyFields.current.add(fieldId)
    markSaveStatus(fieldId, "saving")
    saveTimers.current.set(
      fieldId,
      setTimeout(() => saveField(fieldId), 700),
    )
  }

  const updateValue = (field: SyllabusField, value: DocumentNode): void => {
    const current = syllabusRef.current
    if (!current || !isTeacherField(field) || !canEditNow() || conflictRef.current) return
    setSyllabus(withField(current, field.id, { value }))
    setEditedHere(true)
    setEditedKeys((keys) => new Set([...keys, field.key]))
    clearFieldValidation(field.id)
    scheduleSave(field.id)
  }

  const settleSaves = async (): Promise<void> => {
    let waited: Promise<void>
    do {
      waited = pendingSave.current
      await waited
    } while (waited !== pendingSave.current)
  }

  const flushAutosave = async (): Promise<boolean> => {
    if (canEditNow() && !conflictRef.current) {
      for (const fieldId of [...dirtyFields.current]) saveField(fieldId)
    }
    await settleSaves()
    if (!hasUnsavedChanges()) setSaveFailed(false)

    return !conflictRef.current && !hasUnsavedChanges()
  }

  const blockFromAssistant = (): void => {
    setAssistantOpen(false)
    setLocalBlockReason(PAUSED_MESSAGE)
  }

  const confirmLeave = async (): Promise<boolean> => {
    if (!hasUnsavedChanges()) {
      await settleSaves()
      if (!hasUnsavedChanges()) return true
    }
    if (await flushAutosave()) return true

    return askToDiscard()
  }

  const leave = async (go: () => void): Promise<void> => {
    if (hasUnsavedChanges() || inFlight.current > 0) {
      if (!(await confirmLeave())) return
    }
    go()
  }

  useLeaveGuard({
    needed: () => hasUnsavedChanges() || inFlight.current > 0,
    confirm: confirmLeave,
    navigate: (href) => router.push(href),
  })

  const openPreview = async (): Promise<void> => {
    setPreviewing(true)
    setSavingPreview(true)
    await flushAutosave()
    setSavingPreview(false)
  }

  const openAssistant = (): void => {
    setAssistantOpen(true)
    void flushAutosave().then(() => queryClient.invalidateQueries({ queryKey: teacherAssistantKeys.chat(syllabusId) }))
  }

  const reloadDraft = (): Promise<void> => {
    saveTimers.current.forEach((timer) => clearTimeout(timer))
    saveTimers.current.clear()
    dirtyFields.current.clear()
    queuedFields.current.clear()
    recovered.current = false
    setSaveStatus({})
    setSaveFailed(false)

    return load()
  }

  const retrySave = async (): Promise<void> => {
    setError(null)
    await flushAutosave()
  }

  const chooseSection = (sectionId: string): void => {
    setChosenSectionId(sectionId)
    keepInAddress(sectionId)
  }

  const goToPart = (fieldId: string | null): void => {
    const sections = syllabusRef.current?.sections ?? []
    const owner =
      fieldId === DELIVERY_FIELD
        ? sections.find((section) => section.id === syllabusRef.current?.fecha_entrega_seccion)
        : fieldId
          ? sections.find((section) => section.fields.some((field) => field.id === fieldId))
          : null
    if (owner && canEditNow()) flushSync(() => chooseSection(owner.id))
    const target = fieldId ? document.getElementById(`field-${fieldId}`) : null
    if (!target) return
    target.scrollIntoView({ behavior: scrollBehavior(), block: "center" })
    target.querySelector<HTMLElement>("input:not([aria-hidden='true']), textarea, button, [contenteditable='true']")?.focus({ preventScroll: true })
  }

  const goToMissingPart = (fieldId: string | null): void => {
    if (previewing) flushSync(() => setPreviewing(false))
    goToPart(fieldId)
  }

  const showValidation = async (): Promise<void> => {
    const current = syllabusRef.current
    if (!current) return
    const { validation } = await validateTeacherSyllabus(current.id)
    flushSync(() => applyValidation(validation.results))
    const blocking = blockingOf(withDeliveryField(validation.results))
    const targets = new Set([...fieldsOf(syllabusRef.current).map((field) => field.id), DELIVERY_FIELD])
    const failing = new Set(blocking.map((result) => result.field_id))
    goToPart([...targets].find((id) => failing.has(id)) ?? null)
    const orphans = blocking.filter((result) => !result.field_id || !targets.has(result.field_id))
    if (orphans.length) setError(orphans.map((result) => result.message).join(" "))
  }

  const submit = async (sign: StatementSigner | null = null): Promise<void> => {
    if (!syllabusRef.current) return
    if (conflictRef.current) {
      setSignOpen(false)
      return
    }
    try {
      setProcessingAction(true)
      setError(null)
      const saved = await flushAutosave()
      if (!conflictRef.current && recoveries.current !== recoveriesBeforeSending.current) {
        setSignOpen(false)
        setError(CHANGED_WHILE_SENDING)
        return
      }
      if (!saved) {
        setSignOpen(false)
        return
      }
      const { id, version_bloqueo: version } = syllabusRef.current!
      let signature = null
      if (sign) {
        const statement = await getTeacherSigningStatement(id, version)
        if (statement.required) signature = sign(statement.statement)
      }
      setSyllabus((await submitTeacherSyllabus(id, version, submitKey.use(`${id}:${version}`), signature)).syllabus)
      submitKey.reset()
      setSignOpen(false)
      setValidationResults(NO_RESULTS)
      toast.success(mustSign ? "Sílabo firmado y finalizado" : "Sílabo enviado correctamente")
      await afterDialogExit()
      router.push(paths.teacher.syllabi)
    } catch (reason) {
      if (sign && isSignatureFailure(reason)) throw reason
      setSignOpen(false)
      if (reason instanceof ApiError && reason.status === 409) setConflict(true)
      if (reason instanceof ApiError && reason.status === 422 && reason.errors.validation) {
        try {
          await showValidation()
          return
        } catch {}
      }
      if (reason instanceof ApiError && reason.status === 403) {
        setLocalBlockReason(PAUSED_MESSAGE)
        return
      }
      setError(reason instanceof ApiError ? reason.message : "No se pudo enviar el sílabo")
    } finally {
      setProcessingAction(false)
    }
  }

  const showFailingBlock = async (): Promise<void> => {
    try {
      if (await flushAutosave()) await showValidation()
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo revisar el sílabo")
    }
  }

  const askSubmit = (): void => {
    if (mustSign) {
      setSignOpen(true)
      return
    }
    if (emptyParts > 0) {
      void showFailingBlock()
      return
    }
    recoveriesBeforeSending.current = recoveries.current
    setError((current) => (current === CHANGED_WHILE_SENDING ? null : current))
    if (mustSign) setSignOpen(true)
    else setConfirmSubmitOpen(true)
  }

  const confirmSubmit = (): void => {
    setConfirmSubmitOpen(false)
    void submit()
  }

  const copyFromSource = async (): Promise<void> => {
    const source = copySource
    setCopySource(null)
    const current = syllabusRef.current
    if (!current || !source) return
    try {
      setProcessingAction(true)
      setError(null)
      if (!(await flushAutosave())) return
      showSyllabus((await copyTeacherSyllabus(current.id, source.id, syllabusRef.current!.version_bloqueo)).syllabus)
      setValidationResults(NO_RESULTS)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) setConflict(true)
      if (reason instanceof ApiError && reason.status === 403) {
        setLocalBlockReason(PAUSED_MESSAGE)
        return
      }
      setError(reason instanceof ApiError ? reason.message : "No se pudo copiar el sílabo")
    } finally {
      setProcessingAction(false)
    }
  }

  const visibleValidationMessages = (fieldId: string): string[] =>
    validationResults.filter((result) => result.field_id === fieldId).map((result) => result.message)

  const loaded = useEffectEvent((next: SyllabusDetail) => applyLoaded(next))
  const notLoaded = useEffectEvent((reason: unknown) => loadFailed(reason))
  const warnBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    if (!hasUnsavedChanges() && inFlight.current === 0) return
    event.preventDefault()
    event.returnValue = ""
  })

  useEffect(() => {
    const timers = saveTimers.current
    const onBeforeUnload = (event: BeforeUnloadEvent): void => warnBeforeUnload(event)
    window.addEventListener("beforeunload", onBeforeUnload)
    void queryClient.fetchQuery({ ...teacherSyllabusQuery(syllabusId), staleTime: 0 })
      .then((response) => loaded(response.syllabus))
      .catch((reason: unknown) => notLoaded(reason))

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      timers.forEach((timer) => clearTimeout(timer))
    }
  }, [queryClient, syllabusId])

  const submitIcon = processingAction ? <Spinner /> : mustSign ? <FileSignature aria-hidden="true" /> : <Send aria-hidden="true" />
  const submitButton = (
    <span data-tour="syllabus-submit" className="flex min-w-0 items-center">
      {submitHint ? (
        <>
          <IconTooltip label={submitHint}>
            <span className="inline-flex" tabIndex={0} aria-describedby="submit-hint">
              <Button disabled={processingAction || conflict} onClick={askSubmit}>
                {submitIcon}
                {submitLabel}
              </Button>
            </span>
          </IconTooltip>
          <span id="submit-hint" className="sr-only">
            {submitHint}
          </span>
        </>
      ) : (
        <Button disabled={processingAction || conflict} onClick={askSubmit}>
          {submitIcon}
          {submitLabel}
        </Button>
      )}
    </span>
  )

  const missingSummary =
    missingParts.length > 0 ? (
      <Alert variant="destructive" data-validation-summary="">
        <AlertTitle>{missingTitle(missingParts.length)}</AlertTitle>
        <AlertDescription>
          <ul className="flex flex-col items-start gap-1">
            {missingParts.map((result) => (
              <li key={`${result.field_id}|${result.message}`}>
                <Button type="button" variant="link" className="h-auto p-0 text-left whitespace-normal text-current" onClick={() => goToMissingPart(result.field_id)}>
                  {result.message}
                </Button>
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    ) : null

  return (
    <>
      <PageFrame
        title={syllabus?.subject ?? ""}
        description={syllabus?.period ?? ""}
        loading={loading}
        actionsSkeleton={loading && !previewHint ? ["w-9 lg:w-32", ...assistantSkeleton, "w-24"] : []}
        headerClass="syllabus-editor-header"
        headerWidth={documentHeaderWidth}
        eyebrow={
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => void leave(() => goBack(router, paths.teacher.syllabi))}>
            <ArrowLeft aria-hidden="true" />
            Volver a mis sílabos
          </Button>
        }
        titleBadge={syllabus ? <SyllabusStateBadge state={syllabus.state} /> : undefined}
        tools={
          <>
            {showEditor ? <SupportDocumentsButton /> : null}
            {syllabus && showEditor ? (
              <Button
                type="button"
                variant={previewing ? "secondary" : "outline"}
                data-labeled-tool
                className="max-lg:size-(--control-height) max-lg:has-[>svg]:px-0"
                aria-label="Vista previa"
                aria-pressed={previewing}
                onClick={() => (previewing ? setPreviewing(false) : void openPreview())}
              >
                <Eye aria-hidden="true" />
                <span className="max-lg:sr-only">Vista previa</span>
              </Button>
            ) : null}
            {assistantShown ? (
              <TeacherAssistantButton
                ref={assistantButton}
                syllabusId={syllabusId}
                chat={assistantChat}
                open={assistantOpen}
                onClick={() => (assistantOpen ? setAssistantOpen(false) : openAssistant())}
              />
            ) : null}
            {syllabus?.state === "aprobado" && syllabus.approved_revision_id ? (
              <Button
                type="button"
                variant="outline"
                data-labeled-tool
                className="max-lg:size-(--control-height) max-lg:has-[>svg]:px-0"
                aria-label="Ver PDF"
                disabled={openingPdf}
                onClick={() => void openPdf(syllabus.approved_revision_id!)}
              >
                {openingPdf ? <Spinner /> : <FileText aria-hidden="true" />}
                <span className="max-lg:sr-only">Ver PDF</span>
              </Button>
            ) : null}
          </>
        }
        actions={
          <>
            {saveFailed && canEdit ? (
              <span className="save-status flex items-center gap-2 text-sm text-destructive-text">
                Sin guardar
                <Button type="button" size="sm" variant="outline" disabled={conflict} onClick={() => void retrySave()}>
                  Reintentar
                </Button>
              </span>
            ) : null}
            {copySources.map((source) => (
              <Button key={source.id} type="button" variant="outline" disabled={processingAction || conflict} onClick={() => setCopySource(source)}>
                <Copy aria-hidden="true" />
                Copiar desde paralelo {source.parallel}
              </Button>
            ))}
            {mustSign ? submitButton : null}
          </>
        }
      >
        <span className="sr-only" role="status" aria-live="polite">
          {saveFailed && canEdit ? "Los últimos cambios no se guardaron" : ""}
        </span>
        {error ? (
          <Alert className="feedback error" variant="destructive">
            <AlertTitle>No se pudo continuar</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              {conflict ? (
                <Button type="button" variant="outline" onClick={() => void reloadDraft()}>
                  Recargar borrador
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        {loadError ? <LoadErrorState
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              void load()
            }}
          /> : null}
        {loading ? <LoadingSkeleton variant={previewHint && !syllabus ? "preview" : "syllabus"} /> : null}

        {syllabus ? (
          <>
            {showBlockReason && !startedOf(syllabus) ? (
              <div className="edit-blocked">
                <ProcessLockAlert title="Edición no disponible" message={editBlockReason ?? undefined} hideAction />
              </div>
            ) : null}
            {startedOf(syllabus) || pausedEdit ? (
              <div className={pausedEdit ? "mx-auto flex w-full max-w-screen-2xl min-w-0 flex-col gap-8" : "mx-auto flex w-full max-w-screen-2xl min-w-0 flex-col gap-8 pb-36"}>
                {showBlockReason && editableOf(syllabus) ? (
                  <div className="edit-blocked">
                    <ProcessLockAlert title="Edición no disponible" message={editBlockReason ?? undefined} hideAction />
                  </div>
                ) : null}
                {mustSign ? (
                  <Alert data-final-signature="">
                    <FileSignature aria-hidden="true" />
                    <AlertDescription>Coordinación aprobó su sílabo y Biblioteca firmó la bibliografía. Solo falta su firma.</AlertDescription>
                  </Alert>
                ) : null}
                {syllabus.state === "correccion_solicitada" && reviewComments.length ? (
                  <ReviewCommentNotice comments={reviewComments} onGo={(comment) => goToPart(allFields.find((candidate) => candidate.key === comment.field_key)?.id ?? null)} />
                ) : null}
                {showEditor && !previewing ? (
                  <PauseBlockZone className="flex min-w-0 flex-col gap-8">
                    {missingSummary}
                    <OptionBankProvider bank={syllabus.option_bank ?? NO_OPTION_BANK}>
                      <SyllabusTeacherForm
                        sections={syllabus.sections}
                        disabled={conflict || pausedEdit}
                        errors={visibleValidationMessages}
                        onValueChange={updateValue}
                        saveStatus={(fieldId) => saveStatus[fieldId]}
                        active={activeSectionId}
                        onActiveChange={chooseSection}
                        sequential={canEdit}
                        comments={fieldComments}
                        finalAction={canEdit ? submitButton : undefined}
                        deliveryDate={
                          deliverySectionId
                            ? {
                                sectionId: deliverySectionId,
                                value: syllabus.fecha_entrega ?? null,
                                onChange: chooseDeliveryDate,
                                status: saveStatus[DELIVERY_FIELD],
                                errors: visibleValidationMessages(DELIVERY_FIELD),
                              }
                            : undefined
                        }
                      />
                    </OptionBankProvider>
                  </PauseBlockZone>
                ) : (
                  <>
                    {previewing ? missingSummary : null}
                    <div role="region" aria-label="Vista previa del sílabo" className="mx-auto w-full" style={{ maxWidth: sheetPixels(syllabus.presentation.document).landscape }}>
                      {savingPreview ? (
                        PREVIEW_LOADING
                      ) : (
                        <DocumentPdf
                          queryKey={teacherKeys.syllabusPdf(syllabusId, syllabus.version_bloqueo)}
                          load={() => getTeacherSyllabusPdf(syllabusId)}
                          title="Documento del sílabo"
                          keep={false}
                          loading={PREVIEW_LOADING}
                          missing={showEditor ? undefined : <SyllabusDocumentPreview presentation={syllabus.presentation} sections={syllabus.sections} />}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </>
        ) : null}

        <Dialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>¿Enviar a revisión?</DialogTitle>
              <DialogDescription>{submitNote}</DialogDescription>
            </DialogHeader>
            {unchangedSinceCorrection ? (
              <Alert className="unchanged-warning">
                <AlertDescription>No ha cambiado nada desde que pidieron la corrección</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirmSubmitOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" disabled={processingAction || conflict} onClick={confirmSubmit}>
                <Send data-icon="inline-start" aria-hidden="true" />
                Enviar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {assistantShown ? (
          <TeacherAssistant
            syllabusId={syllabusId}
            chat={assistantChat}
            open={assistantOpen}
            onOpenChange={(next) => (next ? openAssistant() : setAssistantOpen(false))}
            onBeforeSend={flushAutosave}
            onForbidden={blockFromAssistant}
            opener={assistantButton}
          />
        ) : null}
        <SignatureDialog open={signOpen} onOpenChange={setSignOpen} title="Firmar y finalizar" confirmLabel="Firmar y finalizar" run={(sign) => submit(sign)} />
        <Dialog
          open={copySource !== null}
          onOpenChange={(open) => {
            if (!open) setCopySource(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>¿Copiar desde el paralelo {shownCopySource?.parallel}?</DialogTitle>
              <DialogDescription>
                Todo lo que escribió en este sílabo se reemplazará por lo del paralelo {shownCopySource?.parallel}. Cada paralelo se envía y se firma por separado
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCopySource(null)}>
                Cancelar
              </Button>
              <Button type="button" disabled={processingAction || conflict} onClick={() => void copyFromSource()}>
                <Copy data-icon="inline-start" aria-hidden="true" />
                Copiar contenido
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFrame>
      <UnsavedChangesDialog
        open={discardOpen}
        title="Hay cambios sin guardar"
        description="No se pudieron guardar los últimos cambios. Si sale, perderá esos cambios"
        discardLabel="Salir y descartar cambios"
        onContinue={() => decideDiscard(false)}
        onDiscard={() => decideDiscard(true)}
        onOpenChange={(open) => {
          if (!open) decideDiscard(false)
        }}
      />
    </>
  )
}
