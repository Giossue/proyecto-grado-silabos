"use client"

import { ArrowLeft, Eye, FileSignature, Send, Undo2, UserCheck } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import { commentLibraryReview, getLibraryReviewPdf, verifyLibraryReview, type LibraryReviewDetail } from "@/api/library"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { appTableOptions } from "@/components/domain/syllabus/appTableOptions"
import { CorrectionDeadlineDialog } from "@/components/domain/syllabus/CorrectionDeadlineDialog"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { SigningDateDialog } from "@/components/domain/syllabus/SigningDateDialog"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { DownloadPdfButton } from "@/components/domain/DownloadPdfButton"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { SyllabusDocumentPreview, type PreviewSection } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { stateAndHistoryLines } from "@/lib/reviewSubtitle"
import { afterDialogExit } from "@/lib/dialogExit"
import { applyApiErrors, errorMessages, SERVER_ERROR, serverMessage, useSchemaForm } from "@/lib/forms"
import { cameFrom, goBack } from "@/lib/goBack"
import { libraryListed } from "@silabos/shared/lib/libraryStates"
import { approvedRevisionPdf } from "@/lib/openPdf"
import { isSignatureField } from "@/lib/syllabusForm"
import type { SyllabusField } from "@/api/syllabi"
import { paths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { LibraryBookReasons } from "@/components/domain/library/LibraryBookReasons"
import { libraryBooks } from "@silabos/shared/lib/libraryBooks"
import { libraryCommentFormSchema, OTHER_REASON, type LibraryCommentValues } from "@silabos/shared/schemas/library"
import { useMissingPage } from "@/composables/useMissingPage"
import { missingRecord, queryErrorMessage } from "@/lib/queryClient"
import { libraryReviewQuery } from "@/queries/library"
import { useDeadline } from "@/state/deadline"

type LibraryAction = "return" | "sign" | "send"
type LibraryReview = LibraryReviewDetail & { newer_submission?: boolean; deadline_passed?: boolean }

const EMPTY_COMMENT: LibraryCommentValues = { reasons: [], other: "", books: [] }

export default function LibraryReviewDetailPage() {
  const router = useRouter()
  const revisionId = String(useParams<{ revision: string }>().revision)
  const { deadline } = useDeadline()
  const query = useQuery({ ...libraryReviewQuery(revisionId), placeholderData: keepPreviousData })
  const review: LibraryReview | null = query.data?.review ?? null
  const loading = query.isFetching
  const missing = missingRecord(query)
  useMissingPage(missing)
  const loadError = missing ? "" : (queryErrorMessage(query, "No se pudo cargar la bibliografía") ?? "")
  const [returnOpen, setReturnOpen] = useState(false)
  const [lateOpen, setLateOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const commentForm = useSchemaForm(libraryCommentFormSchema, { defaultValues: EMPTY_COMMENT })
  const { errors: commentErrors, isSubmitting: sending } = commentForm.formState
  const selectedReasons = commentForm.watch("reasons") ?? []
  const otherReason = commentForm.watch("other") ?? ""
  const reasonErrors = errorMessages(commentErrors.reasons) ?? []
  const otherErrors = errorMessages(commentErrors.other) ?? []
  const returnError = serverMessage(commentErrors) ?? ""
  const [sendingOn, setSendingOn] = useState(false)
  const [takeoverFor, setTakeoverFor] = useState<LibraryAction | null>(null)
  const fromHistory = cameFrom(paths.library.history)
  const otherSelected = selectedReasons.includes(OTHER_REASON)
  const canSign = Boolean(review?.can_verify && review.signing_statement)
  const canSendWithoutSigning = Boolean(review?.can_verify && !review.signing_statement)
  // Library only checks the books: the signature box is read in the whole document, once Coordination approves it.
  const fields = (review?.sections ?? []).flatMap((section) =>
    section.fields.filter((field) => !isSignatureField(field as unknown as SyllabusField)).map((field) => ({ ...field, title: field.label.trim() || section.title })),
  )
  const books = libraryBooks(fields.map((field) => ({ key: field.key, label: field.title, value: field.value, document: field.document })))
  const markedBooks = commentForm.watch("books") ?? []
  const booksError = errorMessages(commentErrors.books) ?? []
  const bookErrors = (position: number) => {
    const entry = (commentErrors.books as unknown as Record<number, Record<string, unknown>> | undefined)?.[position]
    return { reasons: errorMessages(entry?.reasons), other: errorMessages(entry?.other) }
  }
  const approvedDocument = review?.approved_document ?? null
  const approvedSections: PreviewSection[] = (approvedDocument?.sections ?? []).map((section) => ({
    id: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.fields.map((field) => ({ ...field, id: field.id ?? field.key })),
  }))
  const stateLabel = review === null || !libraryListed(review.syllabus_state) ? null : review.estado_visible

  const leaveWith = (message: string): void => {
    router.replace(paths.library.reviews)
    toast.success(message)
  }

  const load = (): void => {
    void query.refetch()
  }

  const toggleReason = (code: string, checked: boolean | "indeterminate"): void => {
    const current = commentForm.getValues("reasons") ?? []
    commentForm.setValue("reasons", checked === true ? [...current, code] : current.filter((item) => item !== code))
  }

  const openReturn = (): void => {
    commentForm.clearErrors()
    setReturnOpen(true)
  }

  const sendWithoutSigning = async (date: string): Promise<void> => {
    if (!review) return
    setSendingOn(true)
    try {
      const result = await verifyLibraryReview(review.revision_id, null, date)
      setSendOpen(false)
      leaveWith(result.message)
    } catch (failure) {
      toast.error(failure instanceof ApiError ? failure.message : "No se pudo aprobar la bibliografía")
    } finally {
      setSendingOn(false)
    }
  }

  const run = (action: LibraryAction): void => {
    if (action === "return") openReturn()
    else if (action === "sign") setSignOpen(true)
    else setSendOpen(true)
  }

  const act = (action: LibraryAction): void => {
    if (action === "return" && review?.deadline_passed) {
      setLateOpen(true)
      load()
      return
    }
    if (review?.assigned_to_other) {
      setTakeoverFor(action)
      return
    }
    run(action)
  }

  const confirmTakeover = (): void => {
    const action = takeoverFor
    setTakeoverFor(null)
    if (action !== null) run(action)
  }

  const sendReturn = async (values: LibraryCommentValues): Promise<void> => {
    if (!review) return
    const reasons = values.reasons ?? []
    const marked = (values.books ?? []).map(({ field, index, reasons: own, other }) => ({
      field,
      index,
      reasons: own,
      ...(own.includes(OTHER_REASON) ? { other: (other ?? "").trim() } : {}),
    }))
    try {
      const result = await commentLibraryReview(review.revision_id, {
        reasons,
        ...(reasons.includes(OTHER_REASON) ? { other: (values.other ?? "").trim() } : {}),
        ...(marked.length > 0 ? { books: marked } : {}),
      })
      setReturnOpen(false)
      await afterDialogExit()
      leaveWith(result.message)
    } catch (failure) {
      applyApiErrors(commentForm.setError, failure, { fallback: "No se pudo solicitar la corrección. Inténtelo de nuevo", aliases: { "reasons.0": "reasons" } })
      if (failure instanceof ApiError && failure.status < 500 && failure.message) commentForm.setError(SERVER_ERROR, { type: "server", message: failure.message })
    }
  }

  const submitReturn = (event: FormEvent<HTMLFormElement>): void => {
    if (books.length > 0 && (commentForm.getValues("books") ?? []).length === 0) {
      event.preventDefault()
      commentForm.setError("books", { type: "client", message: "Elija al menos un libro" })
      return
    }
    void commentForm.handleSubmit(sendReturn)(event)
  }

  const approve = async (sign: StatementSigner, date: string): Promise<void> => {
    if (!review?.signing_statement) return
    const result = await verifyLibraryReview(review.revision_id, sign(review.signing_statement), date)
    setSignOpen(false)
    await afterDialogExit()
    leaveWith(result.message)
  }

  const backLink = (
    <Button type="button" variant="link" className="h-auto px-0" onClick={() => goBack(router, fromHistory ? paths.library.history : paths.library.reviews)}>
      <ArrowLeft aria-hidden="true" />
      {fromHistory ? "Volver al historial" : "Volver a revisiones"}
    </Button>
  )

  if (review && !loadError) {
    return (
      <PageFrame
        title={review.subject}
        description={stateAndHistoryLines({ status: stateLabel, events: review.timeline })}
        size="large"
        eyebrow={backLink}
        actions={
          <>
            {approvedDocument ? null : (
              <Button
                type="button"
                variant="outline"
                data-labeled-tool
                className="max-lg:size-(--control-height) max-lg:has-[>svg]:px-0 aria-pressed:border-(--input-focus) aria-pressed:bg-control-hover aria-pressed:[box-shadow:var(--input-focus-shadow)]"
                aria-label="Ver PDF"
                aria-pressed={previewing}
                onClick={() => setPreviewing((current) => !current)}
              >
                <Eye aria-hidden="true" />
                <span className="max-lg:sr-only">Ver PDF</span>
              </Button>
            )}
            {approvedDocument ? (
              <DownloadPdfButton queryKey={["library-approved-pdf", approvedDocument.revision_id]} load={() => approvedRevisionPdf(approvedDocument.revision_id)} fileName={`Sílabo ${review.subject}`} />
            ) : null}
            {review.can_comment ? (
              <Button type="button" variant="outline" onClick={() => act("return")}>
                <Undo2 data-icon="inline-start" aria-hidden="true" />
                Solicitar corrección
              </Button>
            ) : null}
            {canSign ? (
              <Button type="button" onClick={() => act("sign")}>
                <FileSignature data-icon="inline-start" aria-hidden="true" />
                Firmar bibliografía
              </Button>
            ) : null}
            {canSendWithoutSigning ? (
              <Button type="button" disabled={sendingOn} onClick={() => act("send")}>
                {sendingOn ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden="true" />}
                Aprobar bibliografía
              </Button>
            ) : null}
          </>
        }
      >
        {review.assigned_to_other ? (
          <Alert>
            <AlertDescription>A cargo de {review.responsible}, responsable de la revisión anterior</AlertDescription>
          </Alert>
        ) : null}

        {approvedDocument ? (
          <div role="region" aria-label="Documento del sílabo aprobado">
            <DocumentPdf
              queryKey={["library-approved-pdf", approvedDocument.revision_id]}
              load={() => approvedRevisionPdf(approvedDocument.revision_id)}
              title="Documento del sílabo"
              fileName={`Sílabo ${review.subject}`}
              loading={<PreviewLoading />}
              missing={<SyllabusDocumentPreview presentation={review.presentation} sections={approvedSections} />}
            />
          </div>
        ) : previewing ? (
          <div role="region" aria-label="Vista previa del sílabo">
            <DocumentPdf
              queryKey={["library-review-pdf", review.revision_id]}
              load={() => getLibraryReviewPdf(review.revision_id)}
              title="Documento del sílabo"
              fileName={`Sílabo ${review.subject}`}
              keep={false}
              loading={<PreviewLoading />}
            />
          </div>
        ) : fields.length ? (
          <article className="flex flex-col gap-6" aria-label="Bibliografía">
            {fields.map((field) => (
              <section key={field.key} className="flex min-w-0 flex-col gap-2">
                <h2 className="text-base font-semibold">{field.title}</h2>
                <FreeTextContent value={field.document ?? field.value} emptyText="Sin completar" options={appTableOptions(field.title)} />
              </section>
            ))}
          </article>
        ) : (
          <EmptyState title="No hay bibliografía en este sílabo" />
        )}

        <CorrectionDeadlineDialog open={lateOpen} onOpenChange={setLateOpen} />
        <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Solicitar corrección</DialogTitle>
              <DialogDescription>{books.length > 0 ? "Marque el libro observado y los motivos de la corrección" : "Marque los motivos de la corrección"}</DialogDescription>
            </DialogHeader>
            <form id="library-comment-form" className="flex flex-col gap-4" noValidate onSubmit={submitReturn}>
              {books.length > 0 ? (
                <Field data-invalid={booksError.length > 0}>
                  <FieldLabel required>Libros</FieldLabel>
                  <LibraryBookReasons
                    books={books}
                    reasons={review.comment_reasons}
                    value={markedBooks}
                    errors={bookErrors}
                    onChange={(next) => {
                      commentForm.clearErrors("books")
                      commentForm.setValue("books", next)
                    }}
                  />
                  <FieldError errors={booksError} />
                </Field>
              ) : (
              <Field data-invalid={reasonErrors.length > 0}>
                <FieldLabel required>Motivos</FieldLabel>
                <div className="flex flex-col gap-3" role="group" aria-label="Motivos de la devolución">
                  {review.comment_reasons.map((reason) => (
                    <div key={reason.code} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        id={`library-reason-${reason.code}`}
                        checked={selectedReasons.includes(reason.code)}
                        onCheckedChange={(checked) => toggleReason(reason.code, checked)}
                      />
                      <label htmlFor={`library-reason-${reason.code}`}>{reason.label}</label>
                    </div>
                  ))}
                </div>
                <FieldError errors={reasonErrors} />
              </Field>
              )}
              {otherSelected ? (
                <Field data-invalid={otherErrors.length > 0}>
                  <FieldLabel htmlFor="library-other-reason" required>
                    Otro motivo
                  </FieldLabel>
                  <Textarea
                    id="library-other-reason"
                    value={otherReason}
                    rows={3}
                    maxLength={1000}
                    placeholder="Ej. Falta la edición 2020 del libro de Pressman"
                    onChange={(event) => commentForm.setValue("other", event.target.value)}
                  />
                  <FieldError errors={otherErrors} />
                </Field>
              ) : null}
              {returnError ? <FeedbackAlert message={returnError} /> : null}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={sending}>
                    Cancelar
                  </Button>
                </DialogClose>
                <Button type="submit" variant="destructive" disabled={sending}>
                  {sending ? <Spinner data-icon="inline-start" /> : <Undo2 data-icon="inline-start" aria-hidden="true" />}
                  Solicitar corrección
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog
          open={takeoverFor !== null}
          onOpenChange={(value) => {
            if (!value) setTakeoverFor(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>A cargo de {review.responsible}</DialogTitle>
              <DialogDescription>{review.responsible} revisó este sílabo y está a cargo. ¿Desea continuar usted con la revisión?</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTakeoverFor(null)}>
                Cancelar
              </Button>
              <Button type="button" onClick={confirmTakeover}>
                <UserCheck data-icon="inline-start" aria-hidden="true" />
                Continuar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <SignatureDialog open={signOpen} onOpenChange={setSignOpen} title="Firmar bibliografía" confirmLabel="Firmar" run={approve} date={{ label: "Fecha de verificación", period: review.period_dates }} />
        <SigningDateDialog
          open={sendOpen}
          onOpenChange={setSendOpen}
          title="Aprobar bibliografía"
          description="Su firma ya está en este sílabo. Elija la fecha de verificación para aprobar la bibliografía"
          label="Fecha de verificación"
          confirmLabel="Aprobar"
          icon={<Send data-icon="inline-start" aria-hidden="true" />}
          period={review.period_dates}
          busy={sendingOn}
          onConfirm={(date) => void sendWithoutSigning(date)}
        />
      </PageFrame>
    )
  }

  if (loadError) {
    return (
      <PageFrame title="Revisión de bibliografía" size="large" eyebrow={backLink}>
        <LoadErrorState message={loadError} onRetry={load} />
      </PageFrame>
    )
  }

  if (loading) {
    const readOnly = deadline?.state === "closed" || fromHistory
    return (
      <PageFrame title="" description={["", ""]} loading actionsSkeleton={readOnly ? ["w-30.5"] : ["w-26", "w-48", "w-47"]} size="large" eyebrow={backLink}>
        {readOnly ? <PreviewLoading /> : <LoadingSkeleton variant="review" />}
      </PageFrame>
    )
  }

  return null
}
