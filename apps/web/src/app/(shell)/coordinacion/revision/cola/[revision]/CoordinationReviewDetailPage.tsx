"use client"

import { ArrowLeft, Check, CheckCheck, FileSignature, MessageSquarePlus, MoreHorizontal, Trash2, Undo2 } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { approveReview, getReviewPdf, requestCorrection, returnSyllabusToDraft, type ReviewDetail } from "@/api/reviews"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { CommentCard, reviewRenderOptions } from "@/components/domain/syllabus/CorrectionComments"
import { CorrectionDeadlineDialog } from "@/components/domain/syllabus/CorrectionDeadlineDialog"
import { ReviewCommentNotice } from "@/components/domain/syllabus/ReviewCommentNotice"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { SigningDateDialog } from "@/components/domain/syllabus/SigningDateDialog"
import { SyllabusDocumentPreview, type PreviewSection } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { afterDialogExit } from "@/lib/dialogExit"
import { cameFrom, goBack } from "@/lib/goBack"
import { forgetOldReviewDrafts, reviewDraft, useReviewDraft } from "@/lib/reviewDraft"
import { stateAndHistoryLines } from "@/lib/reviewSubtitle"
import { reviewAreaPaths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { commentableFields, type ReviewField } from "@/lib/reviewQuotes"
import { changeRequestSchema, correctionCommentFormSchema, CORRECTION_COMMENT_MAX, type CorrectionCommentInput } from "@silabos/shared/schemas/syllabus"
import { useDeadline } from "@/state/deadline"
import { useSession } from "@/state/session"
import { useMissingPage } from "@/composables/useMissingPage"
import { missingRecord, queryErrorMessage } from "@/lib/queryClient"
import { reviewKeys, reviewQuery } from "@/queries/reviews"

const CORRECTION_FAILED = "No se pudo solicitar la corrección. Intente de nuevo"

type DraftComment = Omit<ReviewField, "texts"> & { text: string }

type CommentDraft = { field: ReviewField; editing: boolean }

const commentInputs = (comments: DraftComment[]): CorrectionCommentInput[] => comments.map(({ section_key, field_key, text }) => ({ section_key, field_key, part: null, quote: null, text }))

const recoveredText = (comments: number): string =>
  comments === 0 ? "Se recuperó la nota que no se había enviado" : comments === 1 ? "Se recuperó un comentario que no se había enviado" : `Se recuperaron ${comments} comentarios que no se habían enviado`

const toPreview = (detail: ReviewDetail | null): PreviewSection[] =>
  (detail?.revision.snapshot.sections ?? []).map((section) => ({
    id: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.fields.map((field) => ({ ...field, id: field.id ?? field.key })),
  }))

export default function CoordinationReviewDetailPage() {
  const router = useRouter()
  const revisionId = String(useParams<{ revision: string }>().revision)
  const area = reviewAreaPaths()
  const { deadline } = useDeadline()
  const userId = useSession().session?.user.id ?? ""
  const query = useQuery({ ...reviewQuery(revisionId), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const loading = query.isFetching
  const missing = missingRecord(query)
  useMissingPage(missing)
  const loadError = missing ? "" : (queryErrorMessage(query, "No se pudo cargar la revisión") ?? "")
  const [correctionOpen, setCorrectionOpen] = useState(false)
  const [lateOpen, setLateOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const periodDates = data?.syllabus.period_dates
  const [approveOpen, setApproveOpen] = useState(false)
  const [returning, setReturning] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const correctionForm = useSchemaForm(changeRequestSchema, { defaultValues: { justification: "", comments: [] } })
  const correcting = correctionForm.formState.isSubmitting
  const correctionJustification = String(correctionForm.watch("justification") ?? "")
  const correctionErrors = errorMessages(correctionForm.formState.errors.justification) ?? []
  const [approving, setApproving] = useState(false)
  const held = useReviewDraft(userId, revisionId)
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null)
  const commentForm = useSchemaForm(correctionCommentFormSchema, { defaultValues: { text: "" } })
  const commentText = String(commentForm.watch("text") ?? "")
  const commentErrors = errorMessages(commentForm.formState.errors.text) ?? []
  const finished = Boolean(data?.convocation_closed && deadline?.state !== "closed")
  const approved = data?.syllabus.state === "aprobado"
  // Vuelve a la lista de donde se llegó. Sin saberlo, un sílabo aprobado no está en la cola: va al historial si el proceso terminó y, si no, al seguimiento.
  const origin = cameFrom(area.periodHistory) ? "history" : cameFrom(area.tracking) ? "tracking" : cameFrom(area.reviews) ? "queue" : finished && approved ? "history" : approved ? "tracking" : "queue"
  const back = { history: { path: area.periodHistory, label: "Volver al historial" }, tracking: { path: area.tracking, label: "Volver al seguimiento" }, queue: { path: area.reviews, label: "Volver a la cola" } }[origin]

  const load = (): void => {
    void query.refetch()
  }

  const canReviewCurrent = Boolean(data?.can_decide && data.revision.is_current && data.syllabus.state === "en_revision")
  const canSign = canReviewCurrent && Boolean(data?.signing_statement)
  const canApproveWithoutSigning = canReviewCurrent && !data?.signing_statement
  const pdfKey = [...reviewKeys.detail(revisionId), "pdf", data?.syllabus.state ?? ""]
  const loadPdf = () => getReviewPdf(revisionId)
  const pdf = useQuery({ queryKey: pdfKey, queryFn: loadPdf, enabled: false })
  const pdfFailed = pdf.isError && !(pdf.error instanceof ApiError && pdf.error.status === 404)
  const request = data?.correction_request
  const correctionComments =
    data && request && request.justification !== null
      ? [{ stage: request.stage ?? "coordinacion", comment: request.justification, commented_at: request.requested_at, commented_by: request.requested_by ?? "", revision_number: data.revision.number }]
      : null
  const canReturnToDraft = Boolean(data?.may_return_to_draft && data.revision.is_current)
  const previewSections = useMemo(() => toPreview(data), [data])
  const reviewFields = useMemo(() => commentableFields(data?.revision.snapshot.sections ?? []), [data])
  const comments = useMemo(
    () =>
      held.comments.flatMap(({ id, text }): DraftComment[] => {
        const field = reviewFields.find((item) => item.id === id)
        return field ? [{ id, section_key: field.section_key, field_key: field.field_key, label: field.label, text }] : []
      }),
    [held.comments, reviewFields],
  )
  const commented = useMemo(() => new Set(comments.map((comment) => comment.id)), [comments])
  const decided = data !== null && !query.isPlaceholderData && data.syllabus.stage !== "coordinacion"
  const typing = commentDraft !== null && commentText.trim() !== (comments.find((comment) => comment.id === commentDraft.field.id)?.text ?? "")
  const recovered = useRef(false)

  useEffect(() => forgetOldReviewDrafts(), [])

  useEffect(() => {
    if (decided) reviewDraft(userId, revisionId).forget()
  }, [decided, userId, revisionId])

  useEffect(() => {
    if (!canReviewCurrent || recovered.current) return
    recovered.current = true
    if (comments.length > 0 || held.note) toast.info(recoveredText(comments.length))
  }, [canReviewCurrent, comments.length, held.note])

  useEffect(() => {
    if (!typing && !held.atRisk) return
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [typing, held.atRisk])

  const explainDeadline = (): boolean => {
    if (!data?.deadline_passed) return false
    setLateOpen(true)
    load()
    return true
  }

  const openField = (id: string): void => {
    if (explainDeadline()) return
    const field = reviewFields.find((item) => item.id === id)
    if (!field) return
    const existing = comments.find((comment) => comment.id === id)
    commentForm.reset({ text: existing?.text ?? "" })
    setCommentDraft({ field, editing: existing !== undefined })
  }

  const saveComment = ({ text }: { text?: string }): void => {
    if (!commentDraft) return
    reviewDraft(userId, revisionId).comment(commentDraft.field.id, (text ?? "").trim())
    setCommentDraft(null)
  }

  const removeComment = (id: string): void => {
    reviewDraft(userId, revisionId).uncomment(id)
    setCommentDraft(null)
  }

  const leaveWith = (message: string): void => {
    router.replace(area.reviews)
    toast.success(message)
  }

  const returnToDraft = async (): Promise<void> => {
    if (!data || returning) return
    setReturning(true)
    try {
      const result = await returnSyllabusToDraft(data.syllabus.id)
      setReturnOpen(false)
      await afterDialogExit()
      toast.success(result.message)
      load()
    } catch (failure) {
      toast.error(failure instanceof ApiError ? (failure.errors.syllabus?.[0] ?? failure.message) : "No se pudo devolver el sílabo")
    } finally {
      setReturning(false)
    }
  }

  const openCorrection = (): void => {
    if (explainDeadline()) return
    correctionForm.reset({ justification: held.note, comments: commentInputs(comments) })
    setCorrectionOpen(true)
  }

  const submitCorrection = async (): Promise<void> => {
    if (!data) return
    try {
      const result = await requestCorrection(data.revision.id, { justification: correctionJustification, comments: commentInputs(comments) })
      reviewDraft(userId, revisionId).forget()
      setCorrectionOpen(false)
      await afterDialogExit()
      leaveWith(result.message)
    } catch (failure) {
      const fieldErrors =
        failure instanceof ApiError
          ? [...(failure.errors.justification ?? []), ...(failure.errors.revision ?? []), ...Object.entries(failure.errors).filter(([key]) => key.startsWith("comments.")).flatMap(([, messages]) => messages)]
          : []
      const shown = fieldErrors.length ? fieldErrors : [failure instanceof ApiError && failure.status < 500 ? failure.message : CORRECTION_FAILED]
      correctionForm.setError("justification", { type: "server", message: shown[0], types: Object.fromEntries(shown.map((text, index) => [`server${index}`, text])) })
    }
  }

  const approve = async (sign: StatementSigner, date: string): Promise<void> => {
    if (!data?.signing_statement) return
    const result = await approveReview(data.revision.id, sign(data.signing_statement), date)
    reviewDraft(userId, revisionId).forget()
    setSignOpen(false)
    await afterDialogExit()
    leaveWith(result.message)
  }

  const approveWithoutSigning = async (date: string): Promise<void> => {
    if (!data) return
    setApproving(true)
    try {
      const result = await approveReview(data.revision.id, null, date)
      reviewDraft(userId, revisionId).forget()
      setApproveOpen(false)
      await afterDialogExit()
      leaveWith(result.message)
    } catch (failure) {
      toast.error(failure instanceof ApiError ? failure.message : "No se pudo aprobar el sílabo")
    } finally {
      setApproving(false)
    }
  }

  const backLink = (
    <Button type="button" variant="link" className="h-auto px-0" onClick={() => goBack(router, back.path)}>
      <ArrowLeft aria-hidden="true" />
      {back.label}
    </Button>
  )

  const closedBanner = finished && !approved ? <ProcessLockAlert bar title="Proceso de sílabos finalizado" message="Este sílabo queda solo para consulta" hideAction /> : null

  if (data && !loadError) {
    const fallbackPreview = (
      <div data-review-fallback="">
        <SyllabusDocumentPreview presentation={data.presentation} sections={previewSections} renderOptions={reviewRenderOptions} />
      </div>
    )

    return (
      <>
        <PageFrame
          size="large"
          title={data.syllabus.subject}
          description={stateAndHistoryLines({
            status: !data.revision.is_current ? null : data.syllabus.estado_visible,
            events: data.timeline,
          })}
          eyebrow={backLink}
          tools={
            canReturnToDraft ? (
              <MenuTooltip label="Más">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="icon" aria-label="Más">
                      <MoreHorizontal aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      <DropdownMenuItem disabled={returning} onSelect={() => setReturnOpen(true)}>
                        <Undo2 data-icon="inline-start" aria-hidden="true" />
                        Devolver a borrador
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </MenuTooltip>
            ) : undefined
          }
          actions={
            <>
              {data.revision.is_current && data.syllabus.estado_visible === "aprobado" ? (
                <DownloadPdfButton queryKey={pdfKey} load={loadPdf} fileName={`Sílabo ${data.syllabus.subject}`} />
              ) : null}
              {canReviewCurrent ? (
                <Button type="button" variant="outline" onClick={openCorrection}>
                  <Undo2 data-icon="inline-start" aria-hidden="true" />
                  Solicitar corrección
                </Button>
              ) : null}
              {canSign ? (
                <Button type="button" onClick={() => setSignOpen(true)}>
                  <FileSignature data-icon="inline-start" aria-hidden="true" />
                  Firmar y aprobar
                </Button>
              ) : null}
              {canApproveWithoutSigning ? (
                <Button type="button" onClick={() => setApproveOpen(true)}>
                  <CheckCheck data-icon="inline-start" aria-hidden="true" />
                  Aprobar
                </Button>
              ) : null}
            </>
          }
        >
          {closedBanner}
          {correctionComments ? <ReviewCommentNotice comments={correctionComments} /> : null}

          <div className="flex min-w-0 flex-col gap-4">
            <div role="region" aria-label="Documento del sílabo" data-review-document="">
              <DocumentPdf
                key={revisionId}
                queryKey={pdfKey}
                load={loadPdf}
                title="Documento del sílabo"
                fileName={`Sílabo ${data.syllabus.subject}`}
                loading={<PreviewLoading />}
                missing={fallbackPreview}
                viewer={
                  canReviewCurrent
                    ? (pdf) => <PdfJsViewer pdf={pdf} title="Documento del sílabo" fileName={`Sílabo ${data.syllabus.subject}`} fields={reviewFields} commented={commented} loading={<PreviewLoading />} onOpenField={openField} />
                    : undefined
                }
              />
            </div>
            {pdfFailed ? fallbackPreview : null}
          </div>

          <CorrectionDeadlineDialog open={lateOpen} onOpenChange={setLateOpen} />
          <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Solicitar corrección</DialogTitle>
                <DialogDescription className="sr-only">El sílabo vuelve al docente para que lo corrija</DialogDescription>
              </DialogHeader>
              <form id="correction-form" className="flex flex-col gap-4" noValidate onSubmit={correctionForm.handleSubmit(submitCorrection)}>
                {comments.length ? (
                  <ul aria-label="Comentarios en el documento" className="flex flex-col gap-2">
                    {comments.map((comment) => (
                      <li key={comment.id}>
                        <CommentCard comment={{ ...comment, part: null, quote: null }}>
                          <Button type="button" variant="outline" size="sm" onClick={() => removeComment(comment.id)}>
                            <Trash2 data-icon="inline-start" aria-hidden="true" />
                            Quitar
                          </Button>
                        </CommentCard>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Field data-invalid={correctionErrors.length > 0}>
                  <FieldLabel htmlFor="correction-justification" className="sr-only" required={comments.length === 0}>
                    Nota para el docente
                  </FieldLabel>
                  <Textarea
                    id="correction-justification"
                    aria-required={comments.length === 0}
                    value={correctionJustification}
                    rows={4}
                    placeholder={comments.length ? "Escriba una nota general (opcional)" : "Escriba su nota para el docente"}
                    onChange={(event) => {
                      correctionForm.setValue("justification", event.target.value)
                      reviewDraft(userId, revisionId).writeNote(event.target.value)
                    }}
                  />
                  <FieldError errors={correctionErrors} />
                </Field>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={correcting}>
                      Cancelar
                    </Button>
                  </DialogClose>
                  <Button type="submit" disabled={correcting}>
                    {correcting ? <Spinner data-icon="inline-start" /> : <Undo2 data-icon="inline-start" aria-hidden="true" />}
                    Solicitar corrección
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={commentDraft !== null} onOpenChange={(open) => !open && setCommentDraft(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{commentDraft?.field.label}</DialogTitle>
                <DialogDescription className="sr-only">Comentario para el docente sobre esta pregunta</DialogDescription>
              </DialogHeader>
              <form id="review-comment-form" className="flex flex-col gap-4" noValidate onSubmit={commentForm.handleSubmit(saveComment)}>
                <Field data-invalid={commentErrors.length > 0}>
                  <FieldLabel htmlFor="review-comment" className="sr-only">
                    Comentario
                  </FieldLabel>
                  <Textarea
                    id="review-comment"
                    aria-required="true"
                    autoFocus
                    value={commentText}
                    rows={3}
                    maxLength={CORRECTION_COMMENT_MAX}
                    placeholder="Escriba su comentario para el docente"
                    onChange={(event) => commentForm.setValue("text", event.target.value)}
                  />
                  <FieldError errors={commentErrors} />
                </Field>
                <DialogFooter>
                  {commentDraft?.editing ? (
                    <Button type="button" variant="outline" className="sm:mr-auto" onClick={() => removeComment(commentDraft.field.id)}>
                      <Trash2 data-icon="inline-start" aria-hidden="true" />
                      Quitar
                    </Button>
                  ) : null}
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancelar
                    </Button>
                  </DialogClose>
                  <Button type="submit">
                    {commentDraft?.editing ? <Check data-icon="inline-start" aria-hidden="true" /> : <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />}
                    {commentDraft?.editing ? "Guardar" : "Comentar"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={returnOpen} onOpenChange={(open) => !returning && setReturnOpen(open)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>¿Devolver a borrador?</DialogTitle>
                <DialogDescription>
                  El sílabo dejará de estar aprobado. El docente conserva lo que escribió y deberá enviarlo y firmarlo de nuevo
                  {data.deadline_passed ? ". El plazo de entrega ya venció: no podrá editarlo hasta que Administración lo prorrogue" : null}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={returning}>
                    Cancelar
                  </Button>
                </DialogClose>
                <Button type="button" disabled={returning} onClick={() => void returnToDraft()}>
                  {returning ? <Spinner data-icon="inline-start" /> : <Undo2 data-icon="inline-start" aria-hidden="true" />}
                  Devolver a borrador
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <SignatureDialog open={signOpen} onOpenChange={setSignOpen} title="Firmar y aprobar" confirmLabel="Firmar y aprobar" run={approve} date={{ label: "Fecha de revisión", period: periodDates }} />
          <SigningDateDialog
            open={approveOpen}
            onOpenChange={setApproveOpen}
            title="Aprobar sílabo"
            description="Su firma ya está en este sílabo. Elija la fecha de revisión para aprobarlo"
            label="Fecha de revisión"
            confirmLabel="Aprobar"
            icon={<CheckCheck data-icon="inline-start" aria-hidden="true" />}
            period={periodDates}
            busy={approving}
            onConfirm={(date) => void approveWithoutSigning(date)}
          />
        </PageFrame>
      </>
    )
  }

  if (loadError) {
    return (
      <PageFrame title="Revisión del sílabo" size="large" eyebrow={backLink}>
        {closedBanner}
        <LoadErrorState message={loadError} onRetry={load} />
      </PageFrame>
    )
  }

  if (loading) {
    const readOnly = deadline?.state === "closed" || origin === "history"
    return (
      <PageFrame title="" description={["", ""]} loading actionsSkeleton={readOnly ? ["w-30.5"] : ["w-48", "w-44"]} size="large" eyebrow={backLink}>
        <PreviewLoading />
      </PageFrame>
    )
  }

  return null
}
