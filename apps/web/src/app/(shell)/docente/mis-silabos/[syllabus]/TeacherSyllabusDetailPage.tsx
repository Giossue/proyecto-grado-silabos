"use client"

import { PauseBlockZone } from "@/components/domain/PauseBlockZone"
import { ArrowLeft, CloudOff, Copy, Eye, FileSignature, Send } from "lucide-react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { ApiError } from "@/api/client"
import { focusWritable } from "@/lib/focusWritable"
import { stateAndHistoryLines } from "@/lib/reviewSubtitle"
import {
  copyTeacherSyllabus,
  getTeacherSigningStatement,
  getTeacherSyllabusPdf,
  restoreSyllabusVersion,
  saveTeacherAnswer,
  startTeacherSyllabus,
  submitTeacherSyllabus,
  validateTeacherSyllabus,
  type SyllabusDetail,
  type SyllabusField,
} from "@/api/syllabi"
import { AssistantGuard } from "@/components/domain/ai/AssistantGuard"
import { TeacherAssistantButton } from "@/components/domain/ai/TeacherAssistantButton"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { ReviewCommentNotice } from "@/components/domain/syllabus/ReviewCommentNotice"
import type { TeacherComment } from "@/lib/reviewComments"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { UnsavedAnswersNotice, type UnsavedPlace, type UnsavedText } from "@/components/domain/syllabus/UnsavedAnswersNotice"
import { SyllabusDocumentPreview } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { SyllabusToolsMenu } from "@/components/domain/syllabus/SyllabusToolsMenu"
import { isSyllabusPreview } from "@/components/domain/syllabus/syllabusPreview"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { OptionBankProvider } from "@/components/domain/syllabus/OptionBankContext"
import { documentOf, fieldProblem, isFieldIncomplete, SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { useLeaveGuard } from "@/components/domain/syllabus/useLeaveGuard"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useDiscardConfirmation } from "@/composables/useDiscardConfirmation"
import { useMissingPage } from "@/composables/useMissingPage"
import { attemptKey } from "@/lib/attemptKey"
import { afterDialogExit, useShownWhileClosing } from "@/lib/dialogExit"
import { cameFrom, goBack } from "@/lib/goBack"
import { scrollBehavior } from "@/lib/motion"
import { registerPendingWork } from "@/lib/pendingWork"
import { answerOf, fittingAnswer, valueOf } from "@/lib/questionAnswers"
import { paths } from "@/lib/routes"
import { syllabusConditions } from "@/lib/responseConditions"
import { stableJson } from "@/lib/stableJson"
import { fieldTitle, isTeacherField, teacherFormFields } from "@/lib/syllabusForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { toast } from "@/lib/toast"
import { handleUnauthorized } from "@/lib/unauthorized"
import { forgetOldUnsavedAnswers, unsavedAnswers, type UnsavedAnswers } from "@/lib/unsavedAnswers"
import { teacherKeys, teacherSyllabusQuery } from "@/queries/teacher"
import { assistantRefused, teacherAssistantKeys, teacherAssistantQuery } from "@/queries/teacherAssistant"
import { useSession } from "@/state/session"
import { COPYABLE_STATES } from "@silabos/shared/lib/syllabusStates"

const loadAssistant = () => import("@/components/domain/ai/TeacherAssistant")
const TeacherAssistant = lazy(() => loadAssistant().then((module) => ({ default: module.TeacherAssistant })))

type ValidationResult = { field_id: string | null; code: string; severity: string; message: string }
type CopySource = { id: string; parallel: string }
type SaveStatus = "saving" | "saved"

const PAUSED_MESSAGE = "El proceso de sílabos está en pausa. Podrá continuar la edición cuando se reanude"
const NOT_EDITABLE_MESSAGE = "El sílabo no admite cambios en este momento"
const EDITABLE_STATES = ["borrador", "correccion_solicitada"]
const WRITING_STATES = ["sin_iniciar", ...EDITABLE_STATES]
const NO_ACCESS_MESSAGE = "No tiene acceso a este sílabo o ya no está a su cargo"
const NO_RESULTS: ValidationResult[] = []
const NO_TEXTS: UnsavedText[] = []
const RETRY_FIRST_MS = 3_000
const RETRY_MAX_MS = 60_000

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
  local ?? (syllabus?.editable === false ? (syllabus.edit_block_reason ?? NOT_EDITABLE_MESSAGE) : null)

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

type FieldState = "right" | "wrong" | "hidden"

const fieldStateOf = (syllabus: SyllabusDetail, field: SyllabusField): FieldState => {
  const { hidden, answers } = syllabusConditions(syllabus.sections, documentOf)
  if (fieldProblem(field, answers) === null) return "right"
  return hidden.has(field.key) ? "hidden" : "wrong"
}

const savedAnswersOf = (syllabus: SyllabusDetail): Map<string, string> => new Map(fieldsOf(syllabus).map((field) => [field.id, stableJson(answerOf(field))]))

/** `known`: si lo que el servidor tiene en ese campo salió de esta pantalla (lo último guardado o un intento cuya respuesta se perdió). */
const withUnsaved = (fresh: SyllabusDetail, local: SyllabusDetail, known: (fieldId: string, answer: string) => boolean, fieldIds: string[]): SyllabusDetail | null =>
  fieldIds.reduce<SyllabusDetail | null>((merged, fieldId) => {
    const mine = fieldsOf(local).find((field) => field.id === fieldId)
    const theirs = fieldsOf(fresh).find((field) => field.id === fieldId)
    if (!merged || !mine || !theirs || !known(fieldId, stableJson(answerOf(theirs))) || stableJson(mine.template) !== stableJson(theirs.template)) return null

    return withField(merged, fieldId, { value: mine.value })
  }, fresh)

const savedStatusOf = (syllabus: SyllabusDetail): Record<string, SaveStatus> =>
  Object.fromEntries(fieldsOf(syllabus).filter((field) => field.value && answerOf(field) !== null).map((field) => [field.id, "saved"]))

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

const timesSent = (syllabus: SyllabusDetail): number => syllabus.revisions?.length ?? 0

const writtenIn = (answer: unknown): string =>
  typeof answer === "string" || typeof answer === "number" ? String(answer) : answer && typeof answer === "object" ? Object.values(answer).map(writtenIn).filter(Boolean).join("\n") : ""

const isDocument = (answer: unknown): boolean => typeof answer === "object" && answer !== null && (answer as DocumentNode).type === "doc"

/** Sin conexión, con el servidor caído o saturado: vale la pena volver a intentarlo tal cual. */
const savesLater = (reason: unknown): boolean => !(reason instanceof ApiError) || reason.status >= 500 || reason.status === 408 || reason.status === 429

const missingTitle = (count: number): string => (count === 1 ? "Falta 1 elemento por completar" : `Faltan ${count} elementos por completar`)


const CHANGED_WHILE_SENDING = "El sílabo cambió. Revíselo y vuelva a enviarlo"

const SECTION_PARAM = "seccion"

const PREVIEW_LOADING = <PreviewLoading />

const showMessage = (message: HTMLElement): void => {
  message.scrollIntoView({ behavior: scrollBehavior(), block: "center" })
  message.tabIndex = -1
  message.focus({ preventScroll: true })
}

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
  const fromHistory = cameFrom(paths.teacher.history)
  const [savingPreview, setSavingPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveError = useRef<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  useMissingPage(missing)
  const [validationResults, setValidationResults] = useState<ValidationResult[]>(NO_RESULTS)
  const [processingAction, setProcessingAction] = useState(false)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [copySource, setCopySource] = useState<CopySource | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [unreachable, setUnreachable] = useState(false)
  const [unsavedTexts, setUnsavedTexts] = useState(NO_TEXTS)
  const [replacing, setReplacing, replacingRef] = useTracked(false)
  const [saveStatus, setSaveStatus] = useState<Record<string, SaveStatus>>({})
  const [unchangedSinceCorrection, setUnchangedSinceCorrection] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantUsed, setAssistantUsed] = useState(false)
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
  const triedAnswers = useRef<Map<string, Set<string>>>(new Map())
  const pendingSave = useRef<Promise<void>>(Promise.resolve())
  const inFlight = useRef(0)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retries = useRef(0)
  const left = useRef(false)
  const userId = useSession().session?.user.id ?? null

  const editBlockReason = blockReasonOf(syllabus, localBlockReason)
  const canEdit = canEditOf(syllabus, localBlockReason)
  const showBlockReason = editBlockReason !== null && (localBlockReason !== null || syllabus?.edit_blocked_by_convocation !== true)
  const pausedEdit = editBlockReason !== null && WRITING_STATES.includes(syllabus?.state ?? "")
  const showEditor = canEdit || pausedEdit
  const canStart = canStartOf(syllabus, localBlockReason)
  const unsavedPlace: UnsavedPlace = localBlockReason === NO_ACCESS_MESSAGE ? "ajeno" : canEdit ? "abierto" : pausedEdit ? "pausado" : "enviado"
  const allFields = fieldsOf(syllabus)
  const reviewComments = (syllabus?.review_comments ?? []).toSorted(
    (left, right) => new Date(right.commented_at).getTime() - new Date(left.commented_at).getTime(),
  )
  const latestStage = reviewComments[0]?.stage
  const anchoredSource = syllabus?.state === "correccion_solicitada" ? reviewComments[0] : undefined
  const fieldComments: TeacherComment[] = (anchoredSource?.field_comments ?? []).map((comment, index) => ({
    ...comment,
    index,
  }))
  const submitNote =
    latestStage === undefined
      ? "El sílabo pasa a revisión. Verifique que esté completo"
      : `El sílabo pasa a revisión. Verifique que atendió las correcciones solicitadas por ${latestStage === "biblioteca" ? "Biblioteca" : "Coordinación"}`
  const mustSign = syllabus?.state === "en_revision" && syllabus.review_stage === "docente"
  const submitLabel = mustSign ? "Firmar y finalizar" : "Enviar"
  const conditions = syllabusConditions(syllabus?.sections ?? [], documentOf)
  const emptyParts = allFields.filter((field) => isTeacherField(field) && !conditions.hidden.has(field.key) && isFieldIncomplete(field, conditions.answers)).length
  const submitHint = emptyParts === 0 ? "" : emptyParts === 1 ? "Falta 1 campo por completar" : `Faltan ${emptyParts} campos por completar`
  const copySources = canEdit && syllabus && COPYABLE_STATES.includes(syllabus.state) ? (syllabus.copy_sources ?? []) : []
  const visibleSections = (syllabus?.sections ?? []).filter((section) => teacherFormFields(section.fields).length > 0)
  const activeSectionId = visibleSections.find((section) => section.id === chosenSectionId)?.id ?? visibleSections[0]?.id ?? ""
  const loading = (!syllabus || canStart) && !error && !loadError
  const assistantQuery = useQuery({ ...teacherAssistantQuery(syllabusId), enabled: canEdit })
  const assistantChat = assistantRefused(assistantQuery.error) ? null : (assistantQuery.data ?? null)
  const assistantShown = canEdit && (assistantChat?.available === true || assistantOpen)
  const assistantSkeleton = assistantChat?.available === true ? ["w-32"] : []

  const fieldTargets = new Set(allFields.map((field) => field.id))
  const missingParts = blockingOf(validationResults).filter((result) => result.field_id !== null && fieldTargets.has(result.field_id))

  const unsaved = (): UnsavedAnswers | null => (userId === null ? null : unsavedAnswers(userId, syllabusId))
  const hasUnsavedChanges = (): boolean => dirtyFields.current.size > 0
  const canEditNow = (): boolean => canEditOf(syllabusRef.current, localBlockRef.current)

  const clearFieldValidation = (fieldId: string): void => {
    setValidationResults((current) => (current.some((result) => result.field_id === fieldId) ? current.filter((result) => result.field_id !== fieldId) : current))
  }

  const showSyllabus = (next: SyllabusDetail): void => {
    savedAnswers.current = savedAnswersOf(next)
    setSaveStatus(savedStatusOf(next))
    setSyllabus(next)
  }

  /** El servidor ya no deja escribir: se muestra su motivo (pausa, plazo, cierre) y lo que no alcanzó a guardarse. */
  const blockEditing = async (): Promise<void> => {
    setLocalBlockReason(NOT_EDITABLE_MESSAGE)
    try {
      setLocalBlockReason((await queryClient.fetchQuery({ ...teacherSyllabusQuery(syllabusId), staleTime: 0 })).syllabus.edit_block_reason ?? PAUSED_MESSAGE)
    } catch (failure) {
      setLocalBlockReason(failure instanceof ApiError && [403, 404].includes(failure.status) ? NO_ACCESS_MESSAGE : PAUSED_MESSAGE)
    }
    recoverUnsaved()
  }

  const start = async (): Promise<void> => {
    if (!canStartOf(syllabusRef.current, localBlockRef.current)) return
    setError(null)
    try {
      showSyllabus((await startTeacherSyllabus(syllabusId)).syllabus)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        await blockEditing()
        return
      }
      setError(reason instanceof ApiError ? reason.message : "No se pudo iniciar el borrador")
    }
  }

  const applyLoaded = async (next: SyllabusDetail): Promise<void> => {
    showSyllabus(next)
    setValidationResults(next.validation?.results ?? NO_RESULTS)
    setConflict(false)
    setError(null)
    setLoadError(null)
    if (canStartOf(next, localBlockRef.current)) await start()
    else recoverUnsaved()
  }

  const loadFailed = (reason: unknown): void => {
    if (reason instanceof ApiError && reason.status === 401) {
      router.replace(paths.login)
      return
    }
    if (reason instanceof ApiError && reason.status === 404) {
      setMissing(true)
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
      const waiting = [...new Set([...dirtyFields.current, ...queuedFields.current])]
      const merged = local && canEditOf(fresh, localBlockRef.current) ? withUnsaved(fresh, local, (fieldId, answer) => answer === savedAnswers.current.get(fieldId) || triedAnswers.current.get(fieldId)?.has(answer) === true, waiting) : null
      if (!merged) return false
      recoveries.current += 1
      savedAnswers.current = savedAnswersOf(fresh)
      setSyllabus(merged)
      setValidationResults(merged.validation?.results ?? NO_RESULTS)
      for (const fieldId of waiting) saveField(fieldId)

      return true
    } catch {
      return false
    }
  }

  const handleSaveFailure = async (reason: unknown): Promise<void> => {
    if (!savesLater(reason)) setUnreachable(false)
    if (reason instanceof ApiError && reason.status === 409 && (await keepUnsaved())) return
    setSaveFailed(true)
    if (reason instanceof ApiError && (reason.status === 401 || reason.status === 419)) {
      handleUnauthorized(router)
      setError("Su sesión caducó. Al ingresar de nuevo se recuperará lo que no se guardó")
      return
    }
    if (reason instanceof ApiError && reason.status === 409) {
      setConflict(true)
      setError("El borrador cambió en otra sesión. Recárguelo antes de continuar para evitar sobrescribir cambios")
      return
    }
    if (reason instanceof ApiError && (reason.status === 403 || reason.status === 404)) {
      await blockEditing()
      return
    }
    if (savesLater(reason)) {
      setUnreachable(true)
      retryLater()
      return
    }
    saveError.current = reason instanceof ApiError ? reason.message : "No se pudo guardar el cambio"
    setError(saveError.current)
  }

  const stopRetry = (): void => {
    if (retryTimer.current) clearTimeout(retryTimer.current)
    retryTimer.current = null
  }

  const retryLater = (): void => {
    if (left.current || retryTimer.current) return
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null
      void flushAutosave()
    }, Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** retries.current))
    retries.current += 1
  }

  /** Volvió la conexión o la pestaña: no se espera al siguiente reintento. */
  const retryNow = (): void => {
    if (!retryTimer.current) return
    stopRetry()
    void flushAutosave()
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
        const fieldState = field ? fieldStateOf(current, field) : "right"
        if (fieldState !== "right") {
          queuedFields.current.delete(fieldId)
          if (fieldState === "wrong") dirtyFields.current.add(fieldId)
          markSaveStatus(fieldId, null)
          return
        }
        const answer = field ? answerOf(field) : null
        inFlight.current += 1
        try {
          triedAnswers.current.set(fieldId, (triedAnswers.current.get(fieldId) ?? new Set<string>()).add(stableJson(answer)))
          unsaved()?.trying(fieldId, answer)
          const saved = await saveTeacherAnswer(current.id, fieldId, current.version_bloqueo, answer)
          triedAnswers.current.delete(fieldId)
          savedAnswers.current.set(fieldId, stableJson(answer))
          unsaved()?.settle(fieldId, answer)
          retries.current = 0
          setUnreachable(false)
          const latest = syllabusRef.current
          // Guardar una respuesta solo deja el sílabo «sin iniciar» o en «borrador», que se llaman igual como estado visible.
          const stored = saved.estado ?? latest?.state
          const visible = stored === "sin_iniciar" || stored === "borrador" ? stored : latest?.estado_visible
          if (latest && stored && visible) setSyllabus({ ...latest, version_bloqueo: saved.version_bloqueo, state: stored, estado_visible: visible })
          queuedFields.current.delete(fieldId)
          if (!dirtyFields.current.has(fieldId) && !queuedFields.current.has(fieldId)) markSaveStatus(fieldId, "saved")
          recovered.current = false
          if (hasUnsavedChanges()) retryNow()
          else {
            stopRetry()
            setSaveFailed(false)
            setError((current) => (current === saveError.current ? null : current))
          }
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
    if (!current || !isTeacherField(field) || !canEditNow() || conflictRef.current || replacingRef.current) return
    setSyllabus(withField(current, field.id, { value }))
    const owner = current.sections.find((section) => section.fields.some((candidate) => candidate.id === field.id))
    unsaved()?.keep(field.id, {
      label: owner ? fieldTitle(field, owner) : field.label,
      answer: answerOf({ ...field, value }),
      base: savedAnswers.current.get(field.id) ?? stableJson(null),
      sent: timesSent(current),
    })
    clearFieldValidation(field.id)
    scheduleSave(field.id)
  }

  /** Lo que quedó en este equipo sin llegar al servidor: vuelve solo si nadie cambió la respuesta después; si no, se pregunta. */
  const recoverUnsaved = (): void => {
    const current = syllabusRef.current
    const kept = unsaved()
    if (!current || !kept) return
    const editable = canEditNow()
    const texts: UnsavedText[] = []
    const restored: { field: SyllabusField; value: DocumentNode }[] = []
    for (const [fieldId, { label, answer, base, tried = [], sent, at }] of Object.entries(kept.all())) {
      const field = fieldsOf(current).find((candidate) => candidate.id === fieldId && isTeacherField(candidate))
      const stored = field ? (savedAnswers.current.get(fieldId) ?? stableJson(null)) : null
      const fitting = field ? fittingAnswer(field, answer) : null
      const fits = field !== undefined && (fitting !== null || answer === null)
      if (stored === stableJson(answer)) kept.forget(fieldId)
      else if (field && fits && editable && stored !== null && [base, ...tried].includes(stored) && sent === timesSent(current)) restored.push({ field, value: valueOf(field, fitting) })
      else texts.push({ fieldId, label, at, value: field && fits ? valueOf(field, fitting) : isDocument(answer) ? answer : writtenIn(answer), usable: fits && editable })
    }
    for (const { field, value } of restored) updateValue(field, value)
    if (restored.length > 0) toast.info(restored.length === 1 ? "Se recuperó una respuesta que no se había guardado" : `Se recuperaron ${restored.length} respuestas que no se habían guardado`)
    setUnsavedTexts(texts)
  }

  const closeUnsavedText = ({ fieldId }: UnsavedText): void => setUnsavedTexts((texts) => texts.filter((text) => text.fieldId !== fieldId))

  const applyUnsavedText = (text: UnsavedText): void => {
    const field = fieldsOf(syllabusRef.current).find((candidate) => candidate.id === text.fieldId)
    if (field) updateValue(field, text.value as DocumentNode)
    closeUnsavedText(text)
    goToPart(text.fieldId)
  }

  const discardUnsavedText = (text: UnsavedText): void => {
    unsaved()?.forget(text.fieldId)
    closeUnsavedText(text)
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
    void blockEditing()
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
    setAssistantOpen(false)
    setSavingPreview(true)
    await flushAutosave()
    setSavingPreview(false)
  }

  const openAssistant = (): void => {
    setAssistantUsed(true)
    setAssistantOpen(true)
    void flushAutosave().then(() => queryClient.invalidateQueries({ queryKey: teacherAssistantKeys.chat(syllabusId) }))
  }

  const closeFailedAssistant = (): void => {
    setAssistantOpen(false)
    setAssistantUsed(false)
    toast.error("No se pudo abrir el asistente. Recargue la página para intentarlo otra vez")
  }

  const reloadDraft = (): Promise<void> => {
    saveTimers.current.forEach((timer) => clearTimeout(timer))
    saveTimers.current.clear()
    dirtyFields.current.clear()
    queuedFields.current.clear()
    recovered.current = false
    stopRetry()
    setSaveFailed(false)
    setUnreachable(false)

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
    const owner = fieldId ? sections.find((section) => section.fields.some((field) => field.id === fieldId)) : null
    if (owner && canEditNow()) flushSync(() => chooseSection(owner.id))
    const target = fieldId ? document.getElementById(`field-${fieldId}`) : null
    if (!target) return
    const message = target.querySelector<HTMLElement>(":scope > [data-slot='field-error']")
    if (message && target.querySelector("[data-response-table]") && !target.querySelector("[data-missing-cell]")) showMessage(message)
    else focusWritable(target)
  }

  const goToWrongPart = (): boolean => {
    const current = syllabusRef.current
    const wrong = fieldsOf(current).find((field) => current !== null && isTeacherField(field) && fieldStateOf(current, field) === "wrong")
    if (wrong) goToMissingPart(wrong.id)
    return wrong !== undefined
  }

  const showSendError = (message: string): void => {
    flushSync(() => setError(message))
    const alert = document.querySelector<HTMLElement>("[data-page-error]")
    if (alert) showMessage(alert)
  }

  const goToMissingPart = (fieldId: string | null): void => {
    if (previewing) flushSync(() => setPreviewing(false))
    goToPart(fieldId)
  }

  const showValidation = async (): Promise<void> => {
    const current = syllabusRef.current
    if (!current) return
    const { validation } = await validateTeacherSyllabus(current.id)
    flushSync(() => setValidationResults(validation.results))
    const blocking = blockingOf(validation.results)
    const targets = new Set(fieldsOf(syllabusRef.current).map((field) => field.id))
    const failing = new Set(blocking.map((result) => result.field_id))
    goToPart([...targets].find((id) => failing.has(id)) ?? null)
    const orphans = blocking.filter((result) => !result.field_id || !targets.has(result.field_id))
    if (orphans.length) showSendError(orphans.map((result) => result.message).join(" "))
  }

  const submit = async (sign: StatementSigner | null = null, deliveredOn: string | null = null): Promise<void> => {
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
        showSendError(CHANGED_WHILE_SENDING)
        return
      }
      if (!saved) {
        setSignOpen(false)
        goToWrongPart()
        return
      }
      const { id, version_bloqueo: version } = syllabusRef.current!
      let signature = null
      if (sign) {
        const statement = await getTeacherSigningStatement(id, version)
        if (statement.required) signature = sign(statement.statement)
      }
      setSyllabus((await submitTeacherSyllabus(id, version, submitKey.use(`${id}:${version}`), signature, deliveredOn)).syllabus)
      submitKey.reset()
      setSignOpen(false)
      setValidationResults(NO_RESULTS)
      toast.success(mustSign ? "Sílabo firmado y finalizado" : "Sílabo enviado correctamente")
      await afterDialogExit()
      router.push(paths.teacher.syllabi)
    } catch (reason) {
      if (sign && (isSignatureFailure(reason) || (reason instanceof ApiError && reason.status === 403))) throw reason
      setSignOpen(false)
      if (reason instanceof ApiError && reason.status === 409) setConflict(true)
      if (reason instanceof ApiError && reason.status === 422 && reason.errors.validation) {
        try {
          await showValidation()
          return
        } catch {}
      }
      if (reason instanceof ApiError && reason.status === 403) {
        await blockEditing()
        return
      }
      showSendError(reason instanceof ApiError ? reason.message : "No se pudo enviar el sílabo")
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
    if (goToWrongPart()) return
    if (emptyParts > 0) {
      void showFailingBlock()
      return
    }
    recoveriesBeforeSending.current = recoveries.current
    setError((current) => (current === CHANGED_WHILE_SENDING ? null : current))
    if (syllabus?.state !== "correccion_solicitada") {
      setUnchangedSinceCorrection(false)
      setConfirmSubmitOpen(true)
      return
    }
    // Whether the answers read the same as what was sent is asked fresh, after saving what is pending.
    void (async () => {
      let unchanged = false
      try {
        if (await flushAutosave()) unchanged = (await queryClient.fetchQuery({ ...teacherSyllabusQuery(syllabusId), staleTime: 0 })).syllabus.unchanged_since_correction === true
      } catch {
        unchanged = false
      }
      setUnchangedSinceCorrection(unchanged)
      setConfirmSubmitOpen(true)
    })()
  }

  const confirmSubmit = (): void => {
    setConfirmSubmitOpen(false)
    void submit()
  }

  /** Guarda lo pendiente y reemplaza lo escrito por lo que devuelve el servidor. */
  const replaceContent = async (request: (version: number) => Promise<{ syllabus: SyllabusDetail }>, failure: string): Promise<boolean> => {
    if (!syllabusRef.current) return false
    try {
      setProcessingAction(true)
      setError(null)
      if (!(await flushAutosave())) {
        goToWrongPart()
        return false
      }
      setReplacing(true)
      showSyllabus((await request(syllabusRef.current.version_bloqueo)).syllabus)
      setValidationResults(NO_RESULTS)
      return true
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) setConflict(true)
      if (reason instanceof ApiError && reason.status === 403) await blockEditing()
      else setError(reason instanceof ApiError ? reason.message : failure)
      return false
    } finally {
      setReplacing(false)
      setProcessingAction(false)
    }
  }

  const copyFromSource = async (): Promise<void> => {
    const source = copySource
    setCopySource(null)
    if (source) await replaceContent((version) => copyTeacherSyllabus(syllabusId, source.id, version), "No se pudo copiar el sílabo")
  }

  const restoreVersion = async (versionId: string, question: string | null): Promise<boolean> => {
    const restored = await replaceContent((version) => restoreSyllabusVersion(syllabusId, versionId, version, question), "No se pudo recuperar el contenido")
    if (restored) toast.success(question === null ? "Contenido recuperado" : "Respuesta recuperada")
    return restored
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

  const settleBeforeChange = useEffectEvent(() => flushAutosave())
  const pageShown = useEffectEvent((shown: boolean): void => {
    if (shown) retryNow()
    else if (hasUnsavedChanges()) void flushAutosave()
  })
  /** Sale por «Atrás» o cualquier otra vía: lo pendiente se guarda igual y, si no llega, queda en este equipo. */
  const saveOnLeaving = useEffectEvent((): void => {
    stopRetry()
    if (userId !== null && canEditNow() && !conflictRef.current) for (const fieldId of [...dirtyFields.current]) saveField(fieldId)
  })

  useEffect(() => {
    left.current = false
    forgetOldUnsavedAnswers()
    const onVisibility = (): void => pageShown(document.visibilityState !== "hidden")
    const onOnline = (): void => pageShown(true)
    const release = registerPendingWork(() => settleBeforeChange())
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("online", onOnline)

    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("online", onOnline)
      release()
      left.current = true
      saveOnLeaving()
    }
  }, [])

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

  // Solo cuando todo el proceso terminó: aprobado por Coordinación y Biblioteca y firmado por el docente.
  const canDownload = syllabus?.estado_visible === "aprobado"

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
        description={syllabus ? stateAndHistoryLines({ status: syllabus.estado_visible, events: syllabus.timeline }) : previewHint ? ["", ""] : [""]}
        loading={loading}
        actionsSkeleton={loading && !previewHint ? [...assistantSkeleton, "w-(--control-height) lg:w-34", "w-(--control-height)"] : []}
        size="large"
        eyebrow={
          <Button type="button" variant="link" className="h-auto px-0" onClick={() => void leave(() => goBack(router, fromHistory ? paths.teacher.history : paths.teacher.syllabi))}>
            <ArrowLeft aria-hidden="true" />
            {fromHistory ? "Volver al historial" : "Volver a mis sílabos"}
          </Button>
        }
        tools={
          <>
            {assistantShown && !previewing ? (
              <TeacherAssistantButton
                ref={assistantButton}
                syllabusId={syllabusId}
                chat={assistantChat}
                open={assistantOpen}
                onClick={() => (assistantOpen ? setAssistantOpen(false) : openAssistant())}
                onIntent={() => void loadAssistant().catch(() => undefined)}
              />
            ) : null}
            {syllabus && showEditor ? (
              <Button
                type="button"
                variant="outline"
                data-labeled-tool
                className="max-lg:size-(--control-height) max-lg:has-[>svg]:px-0 aria-pressed:border-(--input-focus) aria-pressed:bg-control-hover aria-pressed:[box-shadow:var(--input-focus-shadow)]"
                aria-label="Vista previa"
                aria-pressed={previewing}
                onClick={() => (previewing ? setPreviewing(false) : void openPreview())}
              >
                <Eye aria-hidden="true" />
                <span className="max-lg:sr-only">Vista previa</span>
              </Button>
            ) : null}
            {previewing ? null : (
              <SyllabusToolsMenu
                copySources={copySources}
                copyDisabled={processingAction || conflict}
                onCopy={setCopySource}
                supportDocuments={showEditor}
                versions={
                  syllabus && showEditor && startedOf(syllabus)
                    ? { syllabus: { id: syllabusId, parallel: syllabus.parallels[0] ?? "", period: syllabus.period }, onRestore: canEdit && !conflict ? restoreVersion : undefined }
                    : undefined
                }
              />
            )}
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
            {mustSign ? submitButton : null}
            {canDownload && syllabus ? (
              <DownloadPdfButton queryKey={teacherKeys.syllabusPdf(syllabusId, syllabus.version_bloqueo)} load={() => getTeacherSyllabusPdf(syllabusId)} fileName={`Sílabo ${syllabus.subject}`} />
            ) : null}
          </>
        }
      >
        <span className="sr-only" role="status" aria-live="polite">
          {saveFailed && canEdit ? "Los últimos cambios no se guardaron" : ""}
        </span>
        {error ? (
          <Alert className="feedback error" variant="destructive" data-page-error="">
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
        {unreachable ? (
          <Alert data-unreachable="">
            <CloudOff aria-hidden="true" />
            <AlertTitle>Sin conexión con el servidor</AlertTitle>
            <AlertDescription>Lo que escribe queda en este equipo y se guardará al restablecerse la conexión</AlertDescription>
          </Alert>
        ) : null}
        <UnsavedAnswersNotice texts={unsavedTexts} place={unsavedPlace} onUse={applyUnsavedText} onDiscard={discardUnsavedText} />
        {loadError ? <LoadErrorState
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              void load()
            }}
          /> : null}
        {loading ? previewHint && !syllabus ? PREVIEW_LOADING : <LoadingSkeleton variant="syllabus" className="gap-8" /> : null}

        {syllabus ? (
          <>
            {showBlockReason && !startedOf(syllabus) ? (
              <div className="edit-blocked">
                <ProcessLockAlert title="Edición no disponible" message={editBlockReason ?? undefined} hideAction />
              </div>
            ) : null}
            {startedOf(syllabus) || pausedEdit ? (
              <div className={pausedEdit ? "flex min-w-0 flex-col gap-8" : "flex min-w-0 flex-col gap-8 pb-36"}>
                {showBlockReason && editableOf(syllabus) ? (
                  <div className="edit-blocked">
                    <ProcessLockAlert title="Edición no disponible" message={editBlockReason ?? undefined} hideAction />
                  </div>
                ) : null}
                {syllabus.state === "correccion_solicitada" && reviewComments.length && !previewing ? (
                  <ReviewCommentNotice comments={reviewComments} onGo={(comment) => goToPart(allFields.find((candidate) => candidate.key === comment.field_key)?.id ?? null)} />
                ) : null}
                {showEditor && !previewing ? (
                  <PauseBlockZone className="flex min-w-0 flex-col gap-8">
                    {missingSummary}
                    <OptionBankProvider bank={syllabus.option_bank ?? NO_OPTION_BANK}>
                      <SyllabusTeacherForm
                        sections={syllabus.sections}
                        disabled={conflict || pausedEdit || replacing}
                        errors={visibleValidationMessages}
                        onValueChange={updateValue}
                        saveStatus={(fieldId) => saveStatus[fieldId]}
                        active={activeSectionId}
                        onActiveChange={chooseSection}
                        sequential={canEdit}
                        comments={fieldComments}
                        finalAction={canEdit ? submitButton : undefined}
                      />
                    </OptionBankProvider>
                  </PauseBlockZone>
                ) : (
                  <>
                    {previewing ? missingSummary : null}
                    <div role="region" aria-label="Vista previa del sílabo">
                      {savingPreview ? (
                        PREVIEW_LOADING
                      ) : (
                        <DocumentPdf
                          queryKey={teacherKeys.syllabusPdf(syllabusId, syllabus.version_bloqueo)}
                          load={() => getTeacherSyllabusPdf(syllabusId)}
                          title="Documento del sílabo"
                          fileName={`Sílabo ${syllabus.subject}`}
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
              <p className="unchanged-warning text-sm text-muted-foreground">Sin cambios desde la solicitud de corrección</p>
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
        {assistantShown && assistantUsed ? (
          <AssistantGuard onFailure={closeFailedAssistant}>
            <Suspense>
              <TeacherAssistant
                syllabusId={syllabusId}
                chat={assistantChat}
                returned={anchoredSource !== undefined}
                open={assistantOpen}
                onOpenChange={(next) => (next ? openAssistant() : setAssistantOpen(false))}
                onBeforeSend={flushAutosave}
                onForbidden={blockFromAssistant}
                opener={assistantButton}
              />
            </Suspense>
          </AssistantGuard>
        ) : null}
        <SignatureDialog open={signOpen} onOpenChange={setSignOpen} title="Firmar y finalizar" confirmLabel="Firmar y finalizar" run={(sign, date) => submit(sign, date)} date={{ label: "Fecha de entrega", period: syllabus?.period_dates }} />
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
                El contenido de este sílabo se reemplazará por el del paralelo {shownCopySource?.parallel} y el actual quedará en «Versiones anteriores». Cada paralelo se envía, se revisa y se firma por separado
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCopySource(null)}>
                Cancelar
              </Button>
              <Button type="button" disabled={processingAction || conflict} onClick={() => void copyFromSource()}>
                {processingAction ? <Spinner data-icon="inline-start" /> : <Copy data-icon="inline-start" aria-hidden="true" />}
                Copiar contenido
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageFrame>
      <UnsavedChangesDialog
        open={discardOpen}
        title="Hay cambios sin guardar"
        description="No se pudieron guardar los últimos cambios. Quedan en este equipo y se recuperarán al volver a abrir el sílabo"
        discardLabel="Salir"
        onContinue={() => decideDiscard(false)}
        onDiscard={() => decideDiscard(true)}
        onOpenChange={(open) => {
          if (!open) decideDiscard(false)
        }}
      />
    </>
  )
}
