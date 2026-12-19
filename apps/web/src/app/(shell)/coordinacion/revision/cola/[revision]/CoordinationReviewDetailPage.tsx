"use client"

import { ArrowLeft, Check, CheckCheck, FileSignature, History, MoreHorizontal, RotateCcw, Trash2, Undo2 } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
import { ApiError } from "@/api/client"
import { approveReview, getReviewPdf, requestCorrection, resetSyllabus, type ReviewDetail } from "@/api/reviews"
import { DockedPanel } from "@/components/domain/ai/AssistantWindow"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { CommentCard, reviewRenderOptions } from "@/components/domain/syllabus/CorrectionComments"
import { ReviewPdfViewer, type PdfRect, type PdfSelection } from "@/components/domain/syllabus/ReviewPdfViewer"
import { ReviewCommentNotice } from "@/components/domain/syllabus/ReviewCommentNotice"
import { ReviewVersions } from "@/components/domain/syllabus/ReviewVersions"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { SyllabusDocumentPreview, type PreviewSection } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { DatePicker } from "@/components/DatePicker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { afterDialogExit } from "@/lib/dialogExit"
import { goBack } from "@/lib/goBack"
import { reviewAreaPaths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { anchorOfSelection, type QuoteAnchor } from "@/lib/reviewQuotes"
import { changeRequestSchema, correctionCommentFormSchema, CORRECTION_COMMENT_MAX, type CorrectionCommentInput } from "@silabos/shared/schemas/syllabus"
import { useDeadline } from "@/state/deadline"
import { queryErrorMessage } from "@/lib/queryClient"
import { reviewKeys, reviewQuery } from "@/queries/reviews"

const CORRECTION_FAILED = "No se pudo solicitar la corrección. Intente de nuevo"

const NOT_TEACHER_TEXT = "Ese texto no lo escribe el docente: pídalo en la nota de «Solicitar corrección»"

type DraftComment = QuoteAnchor & { id: string; page: number; rects: PdfRect[]; text: string }

type CommentDraft = { id: string | null; anchor: QuoteAnchor; page: number; rects: PdfRect[] }

const commentInputs = (comments: DraftComment[]): CorrectionCommentInput[] => comments.map(({ section_key, field_key, quote, text }) => ({ section_key, field_key, part: null, quote, text }))

const cameFrom = (listPath: string): boolean => {
  let back = false
  goBack({ back: () => { back = true }, push: () => undefined }, listPath)

  return back
}

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const restartDescription = (reset: ReviewDetail["reset"]): string => {
  const erased = [
    ...(reset.revisions ? [counted(reset.revisions, "revisión", "revisiones")] : []),
    ...(reset.signatures ? [counted(reset.signatures, "firma", "firmas")] : []),
    ...(reset.has_pdf ? ["el PDF"] : []),
  ]
  const list = erased.length > 1 ? `${erased.slice(0, -1).join(", ")} y ${erased.at(-1)}` : (erased[0] ?? "la aprobación")
  return `Se borran ${list}. Se borra lo que escribió el docente y se crea un sílabo nuevo, que debe llenar y enviar otra vez. No se puede deshacer`
}

const toPreview = (detail: ReviewDetail | null): PreviewSection[] =>
  (detail?.revision.snapshot.sections ?? []).map((section) => ({
    id: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.fields.map((field) => ({ ...field, id: field.id ?? field.key })),
  }))

const HISTORY_PANEL = "review-history"

export default function CoordinationReviewDetailPage() {
  const router = useRouter()
  const revisionId = String(useParams<{ revision: string }>().revision)
  const area = reviewAreaPaths()
  const { deadline } = useDeadline()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const query = useQuery({ ...reviewQuery(revisionId), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const loading = query.isFetching
  const loadError = queryErrorMessage(query, "No se pudo cargar la revisión") ?? ""
  const [correctionOpen, setCorrectionOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [reviewDate, setReviewDate] = useState("")
  const [approveOpen, setApproveOpen] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [restartOpen, setRestartOpen] = useState(false)
  const correctionForm = useSchemaForm(changeRequestSchema, { defaultValues: { justification: "", comments: [] } })
  const correcting = correctionForm.formState.isSubmitting
  const correctionJustification = String(correctionForm.watch("justification") ?? "")
  const correctionErrors = errorMessages(correctionForm.formState.errors.justification) ?? []
  const [approving, setApproving] = useState(false)
  const [comments, setComments] = useState<DraftComment[]>([])
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null)
  const commentForm = useSchemaForm(correctionCommentFormSchema, { defaultValues: { text: "" } })
  const commentText = String(commentForm.watch("text") ?? "")
  const commentErrors = errorMessages(commentForm.formState.errors.text) ?? []
  const finished = Boolean(data?.convocation_closed && deadline?.state !== "closed")
  const approved = data?.syllabus.state === "aprobado"
  const fromHistory = cameFrom(area.periodHistory) || (finished && approved)

  const load = (): void => {
    void query.refetch()
  }

  const viewed = data?.history.find((item) => item.id === viewing && item.id !== data.revision.id) ?? null
  const canReviewCurrent = Boolean(!viewed && data?.can_decide && data.revision.is_current && data.syllabus.state === "en_revision")
  const canSign = canReviewCurrent && Boolean(data?.signing_statement)
  const canApproveWithoutSigning = canReviewCurrent && !data?.signing_statement
  const shownId = viewed?.id ?? revisionId
  const pdfKey = [...reviewKeys.detail(shownId), "pdf", data?.syllabus.state ?? ""]
  const loadPdf = () => getReviewPdf(shownId)
  const pdf = useQuery({ queryKey: pdfKey, queryFn: loadPdf, enabled: false })
  const pdfFailed = pdf.isError && !(pdf.error instanceof ApiError && pdf.error.status === 404)
  const statusNotes: string[] = []
  if (data) {
    if (!viewed && data.correction_request?.stage === "biblioteca") statusNotes.push("Corrección solicitada por biblioteca")
  }
  const request = data?.correction_request
  const correctionComments =
    data && request && request.justification !== null
      ? [{ stage: request.stage ?? "coordinacion", comment: request.justification, commented_at: request.requested_at, commented_by: request.requested_by ?? "", revision_number: data.revision.number }]
      : null
  const canReset = Boolean(!viewed && data?.reset.allowed && data.revision.is_current)
  const previewSections = useMemo(() => toPreview(data), [data])
  const marks = comments.map((comment) => ({ id: comment.id, page: comment.page, rects: comment.rects, label: `Comentario en ${comment.label}: ${comment.text}` }))

  useEffect(() => {
    if (comments.length === 0) return
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [comments.length])

  const startComment = (selection: PdfSelection): void => {
    const anchor = data ? anchorOfSelection(data.revision.snapshot.sections, selection.text) : null
    if (!anchor) {
      toast.info(NOT_TEACHER_TEXT)
      return
    }
    commentForm.reset({ text: "" })
    setCommentDraft({ id: null, anchor, page: selection.page, rects: selection.rects })
  }

  const openComment = (id: string): void => {
    const found = comments.find((comment) => comment.id === id)
    if (!found) return
    commentForm.reset({ text: found.text })
    setCommentDraft({ id, anchor: found, page: found.page, rects: found.rects })
  }

  const saveComment = ({ text }: { text?: string }): void => {
    if (!commentDraft) return
    const { section_key, field_key, label, quote } = commentDraft.anchor
    const saved: DraftComment = { id: commentDraft.id ?? crypto.randomUUID(), section_key, field_key, label, quote, page: commentDraft.page, rects: commentDraft.rects, text: (text ?? "").trim() }
    setComments((current) => (commentDraft.id ? current.map((comment) => (comment.id === commentDraft.id ? saved : comment)) : [...current, saved]))
    setCommentDraft(null)
  }

  const removeComment = (id: string): void => {
    setComments((current) => current.filter((comment) => comment.id !== id))
    setCommentDraft(null)
  }

  const leaveWith = (message: string): void => {
    router.replace(area.reviews)
    toast.success(message)
  }

  const restart = async (): Promise<void> => {
    if (!data || restarting) return
    const leaves = Boolean(data.reset.erases_history)
    setRestarting(true)
    try {
      const result = await resetSyllabus(data.syllabus.id)
      setRestartOpen(false)
      await afterDialogExit()
      if (leaves) leaveWith(result.message)
      else {
        toast.success(result.message)
        load()
      }
    } catch (failure) {
      toast.error(failure instanceof ApiError ? (failure.errors.syllabus?.[0] ?? failure.message) : "No se pudo reiniciar el sílabo")
    } finally {
      setRestarting(false)
    }
  }

  const openCorrection = (): void => {
    correctionForm.clearErrors()
    correctionForm.setValue("comments", commentInputs(comments))
    setCorrectionOpen(true)
  }

  const submitCorrection = async (): Promise<void> => {
    if (!data) return
    try {
      const result = await requestCorrection(data.revision.id, { justification: correctionJustification, comments: commentInputs(comments) })
      setComments([])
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

  /** La fecha de revisión del punto 12: se elige dentro de la ventana de aprobación y es obligatoria. */
  const reviewDateField = (
    <Field>
      <FieldLabel htmlFor="fecha-revision" required>
        Fecha de revisión
      </FieldLabel>
      <DatePicker id="fecha-revision" required value={reviewDate} onValueChange={setReviewDate} />
    </Field>
  )

  const approve = async (sign: StatementSigner): Promise<void> => {
    if (!data?.signing_statement) return
    const result = await approveReview(data.revision.id, sign(data.signing_statement), reviewDate)
    setSignOpen(false)
    await afterDialogExit()
    leaveWith(result.message)
  }

  const approveWithoutSigning = async (): Promise<void> => {
    if (!data || !reviewDate) return
    setApproving(true)
    try {
      const result = await approveReview(data.revision.id, null, reviewDate)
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
    <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => goBack(router, fromHistory ? area.periodHistory : area.reviews)}>
      <ArrowLeft aria-hidden="true" />
      {fromHistory ? "Volver al historial" : "Volver a la cola"}
    </Button>
  )

  const closedBanner = finished && !approved ? <ProcessLockAlert banner title="Proceso de sílabos finalizado" message="Este sílabo queda solo para consulta" hideAction /> : null

  if (data && !loadError) {
    const fallbackPreview = (
      <div data-review-fallback="">
        <SyllabusDocumentPreview presentation={data.presentation} sections={previewSections} renderOptions={reviewRenderOptions} />
      </div>
    )

    return (
      <>
        {closedBanner}
        <PageFrame
          headerClass="syllabus-editor-header"
          title={data.syllabus.subject}
          description={data.syllabus.teachers.join(", ")}
          eyebrow={backLink}
          titleBadge={
            <>
              {viewed || !data.revision.is_current ? null : <SyllabusStateBadge state={data.syllabus.state} />}
              {statusNotes.map((note) => (
                <span key={note} className="text-sm text-muted-foreground">
                  {note}
                </span>
              ))}
            </>
          }
          tools={
            <>
              <IconTooltip label="Historial">
                <Button type="button" variant={historyOpen ? "secondary" : "ghost"} size="icon" aria-label="Historial" aria-expanded={historyOpen} aria-controls={historyOpen ? HISTORY_PANEL : undefined} data-review-history="" onClick={() => setHistoryOpen(!historyOpen)}>
                  <History aria-hidden="true" />
                </Button>
              </IconTooltip>
              {canReset ? (
                <MenuTooltip label="Más">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" aria-label="Más">
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuGroup>
                        <DropdownMenuItem variant="destructive" disabled={restarting} onSelect={() => setRestartOpen(true)}>
                          <RotateCcw data-icon="inline-start" aria-hidden="true" />
                          Reiniciar sílabo
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </MenuTooltip>
              ) : null}
            </>
          }
          actions={
            <>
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
          {correctionComments ? (
            <div className="mx-auto w-full max-w-screen-2xl">
              <ReviewCommentNotice comments={correctionComments} />
            </div>
          ) : null}

          <div className="mx-auto flex w-full max-w-screen-2xl min-w-0 flex-col gap-4">
            <div role="region" aria-label="Documento del sílabo" data-review-document="">
              <DocumentPdf
                key={shownId}
                queryKey={pdfKey}
                load={loadPdf}
                title="Documento del sílabo"
                toolbar
                loading={<PreviewLoading />}
                missing={viewed ? undefined : fallbackPreview}
                viewer={
                  canReviewCurrent
                    ? (pdf) => <ReviewPdfViewer pdf={pdf} title="Documento del sílabo" marks={marks} loading={<PreviewLoading />} onComment={startComment} onOpenMark={openComment} />
                    : undefined
                }
              />
            </div>
            {pdfFailed && !viewed ? fallbackPreview : null}
          </div>

          <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Solicitar corrección</DialogTitle>
                <DialogDescription>{comments.length ? "El sílabo vuelve al docente con sus comentarios" : "El sílabo vuelve al docente con su nota"}</DialogDescription>
              </DialogHeader>
              <form id="correction-form" className="flex flex-col gap-4" noValidate onSubmit={correctionForm.handleSubmit(submitCorrection)}>
                {comments.length ? (
                  <ul aria-label="Comentarios en el documento" className="flex flex-col gap-2">
                    {comments.map((comment) => (
                      <li key={comment.id}>
                        <CommentCard comment={{ ...comment, part: null }}>
                          <Button type="button" variant="ghost" size="sm" onClick={() => removeComment(comment.id)}>
                            <Trash2 data-icon="inline-start" aria-hidden="true" />
                            Quitar
                          </Button>
                        </CommentCard>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Field data-invalid={correctionErrors.length > 0}>
                  <FieldLabel htmlFor="correction-justification" required={comments.length === 0}>
                    Nota para el docente
                  </FieldLabel>
                  <Textarea
                    id="correction-justification"
                    aria-required={comments.length === 0}
                    value={correctionJustification}
                    rows={4}
                    placeholder="Ej. Revise los resultados de aprendizaje de la unidad 2"
                    onChange={(event) => correctionForm.setValue("justification", event.target.value)}
                  />
                  <FieldError errors={correctionErrors} />
                </Field>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={correcting}>
                      Cancelar
                    </Button>
                  </DialogClose>
                  <Button type="submit" variant="destructive" disabled={correcting}>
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
                <DialogTitle>{commentDraft?.id ? "Editar comentario" : "Comentar"}</DialogTitle>
                <DialogDescription>{commentDraft ? `El docente lo verá junto a «${commentDraft.anchor.label}»` : null}</DialogDescription>
              </DialogHeader>
              <form id="review-comment-form" className="flex flex-col gap-4" noValidate onSubmit={commentForm.handleSubmit(saveComment)}>
                {commentDraft?.anchor.quote ? <mark className="w-fit max-w-full break-words whitespace-pre-wrap bg-warning/20 text-foreground">{commentDraft.anchor.quote}</mark> : null}
                <Field data-invalid={commentErrors.length > 0}>
                  <FieldLabel htmlFor="review-comment" required>
                    Comentario
                  </FieldLabel>
                  <Textarea
                    id="review-comment"
                    aria-required="true"
                    autoFocus
                    value={commentText}
                    rows={3}
                    maxLength={CORRECTION_COMMENT_MAX}
                    placeholder="Ej. Agregue un resultado que se pueda medir"
                    onChange={(event) => commentForm.setValue("text", event.target.value)}
                  />
                  <FieldError errors={commentErrors} />
                </Field>
                <DialogFooter>
                  {commentDraft?.id ? (
                    <Button type="button" variant="outline" className="sm:mr-auto" onClick={() => removeComment(commentDraft.id ?? "")}>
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
                    <Check data-icon="inline-start" aria-hidden="true" />
                    Guardar
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={restartOpen} onOpenChange={(open) => !restarting && setRestartOpen(open)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>¿Reiniciar sílabo?</DialogTitle>
                <DialogDescription>{restartDescription(data.reset)}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={restarting}>
                    Cancelar
                  </Button>
                </DialogClose>
                <Button type="button" variant="destructive" disabled={restarting} onClick={() => void restart()}>
                  {restarting ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" aria-hidden="true" />}
                  Reiniciar sílabo
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <SignatureDialog open={signOpen} onOpenChange={setSignOpen} title="Firmar y aprobar" confirmLabel="Firmar y aprobar" run={approve} ready={Boolean(reviewDate)}>
            {reviewDateField}
          </SignatureDialog>
          <Dialog open={approveOpen} onOpenChange={(open) => !approving && setApproveOpen(open)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Aprobar sílabo</DialogTitle>
                <DialogDescription>Su firma ya está en este sílabo. Elija la fecha de revisión para aprobarlo</DialogDescription>
              </DialogHeader>
              {reviewDateField}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={approving}>
                    Cancelar
                  </Button>
                </DialogClose>
                <Button type="button" disabled={approving || !reviewDate} onClick={() => void approveWithoutSigning()}>
                  {approving ? <Spinner data-icon="inline-start" /> : <CheckCheck data-icon="inline-start" aria-hidden="true" />}
                  Aprobar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          {historyOpen ? (
            <DockedPanel id={HISTORY_PANEL} title="Historial de versiones" open onClose={() => setHistoryOpen(false)}>
              <ScrollArea type="auto" className="min-h-0 flex-1">
                <ReviewVersions data={data} selectedId={viewed?.id ?? data.revision.id} onSelect={(id) => setViewing(id === data.revision.id ? null : id)} />
              </ScrollArea>
            </DockedPanel>
          ) : null}
        </PageFrame>
      </>
    )
  }

  if (loadError) {
    return (
      <>
        {closedBanner}
        <LoadErrorState message={loadError} onRetry={load} />
      </>
    )
  }

  if (loading) {
    return (
      <PageFrame title="" description="" loading actionsSkeleton={["w-9", "w-44", "w-64"]} headerClass="syllabus-editor-header" eyebrow={backLink}>
        <PreviewLoading />
      </PageFrame>
    )
  }

  return null
}
