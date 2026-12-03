"use client"

import { ArrowLeft, CheckCheck, FileSignature, FileText, GitCompareArrows, Highlighter, History, MoreHorizontal, RotateCcw, Undo2 } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { ApiError } from "@/api/client"
import { approveReview, requestCorrection, resetSyllabus, reviewStageLabel, type ReviewDetail } from "@/api/reviews"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { PageFrame } from "@/components/domain/PageFrame"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { ChangeMarks } from "@/components/domain/syllabus/ChangeMarks"
import { CommentableDocument, CommentCard, DraftNotes, PreviousComments, reviewRenderOptions, type DraftComment } from "@/components/domain/syllabus/CorrectionComments"
import { ReviewCommentNotice } from "@/components/domain/syllabus/ReviewCommentNotice"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { SyllabusDocumentPreview, type PreviewSection } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { DatePicker } from "@/components/DatePicker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { afterDialogExit } from "@/lib/dialogExit"
import { sheetPixels } from "@/lib/documentLayout"
import { goBack } from "@/lib/goBack"
import { openRevisionPdf } from "@/lib/openPdf"
import { reviewAreaPaths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { changeRequestSchema } from "@silabos/shared/schemas/syllabus"
import { useDeadline } from "@/state/deadline"
import { queryErrorMessage } from "@/lib/queryClient"
import { reviewComparisonQuery, reviewQuery } from "@/queries/reviews"

const NO_CHANGES: ReadonlySet<string> = new Set()
const DEFAULT_SHEET_WIDTH = sheetPixels(null).portrait
const CORRECTION_FAILED = "No se pudo solicitar la corrección. Intente de nuevo"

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

export default function CoordinationReviewDetailPage() {
  const router = useRouter()
  const revisionId = String(useParams<{ revision: string }>().revision)
  const area = reviewAreaPaths()
  const { deadline } = useDeadline()
  const queryClient = useQueryClient()
  const query = useQuery({ ...reviewQuery(revisionId), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const loading = query.isFetching
  const loadError = queryErrorMessage(query, "No se pudo cargar la revisión") ?? ""
  const [correctionOpen, setCorrectionOpen] = useState(false)
  const [correctionDestination, setCorrectionDestination] = useState<"biblioteca" | "coordinacion">("biblioteca")
  const [signOpen, setSignOpen] = useState(false)
  const [reviewDate, setReviewDate] = useState("")
  const [approveOpen, setApproveOpen] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [restartOpen, setRestartOpen] = useState(false)
  const correctionForm = useSchemaForm(changeRequestSchema, { defaultValues: { justification: "", comments: [] } })
  const correcting = correctionForm.formState.isSubmitting
  const correctionJustification = String(correctionForm.watch("justification") ?? "")
  const correctionErrors = errorMessages(correctionForm.formState.errors.justification) ?? []
  const [drafts, setDrafts] = useState<DraftComment[]>([])
  const [comparing, setComparing] = useState(false)
  const [highlight, setHighlight] = useState(true)
  const [currentSection, setCurrentSection] = useState<HTMLElement | null>(null)
  const [changedFields, setChangedFields] = useState<ReadonlySet<string>>(NO_CHANGES)
  const [previousDetail, setPreviousDetail] = useState<ReviewDetail | null>(null)
  const [openingPdf, setOpeningPdf] = useState(false)
  const [approving, setApproving] = useState(false)
  const [shownRevision, setShownRevision] = useState(revisionId)

  if (shownRevision !== revisionId) {
    setShownRevision(revisionId)
    setComparing(false)
    setDrafts([])
  }

  const fromHistory = cameFrom(area.periodHistory)

  const load = (): void => {
    void query.refetch()
  }

  const canReviewCurrent = Boolean(data?.can_decide && data.revision.is_current && data.syllabus.state === "en_revision")
  const canSign = canReviewCurrent && Boolean(data?.signing_statement)
  const canApproveWithoutSigning = canReviewCurrent && !data?.signing_statement
  const sheetWidth = data ? sheetPixels(data.presentation.document).portrait : 0
  const stageLabel = reviewStageLabel(data?.syllabus.stage)
  const statusNotes: string[] = []
  if (data) {
    if (!data.revision.is_current) statusNotes.push(`Versión ${data.revision.number} (anterior) · solo consulta`)
    if (data.syllabus.state === "en_revision" && stageLabel) statusNotes.push(stageLabel)
    if (data.correction_request?.stage === "biblioteca") statusNotes.push("Corrección solicitada por biblioteca")
  }
  const request = data?.correction_request
  const correctionComments =
    data && request && request.justification !== null
      ? [{ stage: request.stage ?? "coordinacion", comment: request.justification, commented_at: request.requested_at, commented_by: request.requested_by ?? "", revision_number: data.revision.number }]
      : null
  const currentIndex = data ? data.history.findIndex((item) => item.id === data.revision.id) : -1
  const previousRevision = data && currentIndex > 0 ? data.history[currentIndex - 1]! : null
  const showChanges = Boolean(previousRevision && data?.syllabus.state === "en_revision" && data.revision.is_current)
  const canReset = Boolean(data?.reset.allowed && data.revision.is_current)
  const approvedCurrent = data?.history.find((item) => item.id === data.revision.id && item.approved_at) ?? null
  const previewSections = useMemo(() => toPreview(data), [data])
  const commentable = useMemo(
    () => new Set((data?.revision.snapshot.sections ?? []).flatMap((section) => section.fields.filter((field) => field.commentable).map((field) => `${section.key}.${field.key}`))),
    [data],
  )
  const shownComments = canReviewCurrent ? drafts : (data?.correction_request?.comments ?? [])
  const originOf = (sectionId: string, field: PreviewSection["fields"][number]): string =>
    field.quien_llena === "institucional" ? "plantilla" : commentable.has(`${sectionId}.${field.key}`) ? "docente" : "coordinacion"
  const notesOf = (sectionId: string, field: PreviewSection["fields"][number]) => (
    <DraftNotes
      comments={shownComments.map((comment, index) => ({ comment, index })).filter(({ comment }) => comment.section_key === sectionId && comment.field_key === field.key)}
      onRemove={canReviewCurrent ? (index) => setDrafts((current) => current.filter((_, position) => position !== index)) : undefined}
    />
  )
  const previousSections = useMemo(() => toPreview(previousDetail), [previousDetail])

  const toggleCompare = async (): Promise<void> => {
    if (comparing) {
      setComparing(false)
      return
    }
    if (!data || !previousRevision || !showChanges) return
    try {
      const [before, result] = await Promise.all([queryClient.fetchQuery(reviewQuery(previousRevision.id)), queryClient.fetchQuery(reviewComparisonQuery(previousRevision.id, data.revision.id))])
      setPreviousDetail(before)
      setChangedFields(new Set(result.comparison.changes.map((change) => `${change.section_key}.${change.field_key}`)))
      setHighlight(true)
      setComparing(true)
    } catch (reason) {
      toast.error(reason instanceof ApiError ? reason.message : "No se pudo comparar con la versión anterior")
    }
  }

  const openPdf = async (id: string): Promise<void> => {
    setOpeningPdf(true)
    const failure = await openRevisionPdf(id)
    setOpeningPdf(false)
    if (failure) toast.error(failure)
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
    correctionForm.setValue("comments", drafts)
    setCorrectionOpen(true)
  }

  const submitCorrection = async (): Promise<void> => {
    if (!data) return
    try {
      const note = correctionJustification.trim()
      const result = await requestCorrection(data.revision.id, {
        ...(note || drafts.length === 0 ? { justification: correctionJustification } : {}),
        ...(drafts.length > 0 ? { comments: drafts.map(({ section_key, field_key, part, quote, text }) => ({ section_key, field_key, part, quote, text })) } : {}),
        correction_destination: correctionDestination,
      })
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

  const closedBanner =
    data?.convocation_closed && deadline?.state !== "closed" ? (
      <ProcessLockAlert banner title="Proceso de sílabos finalizado" message="Este sílabo queda solo para consulta" hideAction />
    ) : null

  if (data && !loadError) {
    return (
      <>
        {closedBanner}
        <PageFrame
          headerClass="syllabus-editor-header"
          headerWidth={sheetWidth}
          title={data.syllabus.subject}
          description={`${data.syllabus.period} · ${data.syllabus.teachers.join(", ")}`}
          eyebrow={backLink}
          titleBadge={
            <>
              <SyllabusStateBadge state={data.syllabus.state} />
              {statusNotes.map((note) => (
                <span key={note} className="text-sm text-muted-foreground">
                  {note}
                </span>
              ))}
            </>
          }
          tools={
            <>
              {approvedCurrent ? (
                <IconTooltip label="Ver PDF">
                  <Button type="button" variant="ghost" size="icon" aria-label="Ver PDF" disabled={openingPdf} onClick={() => void openPdf(data.revision.id)}>
                    {openingPdf ? <Spinner /> : <FileText aria-hidden="true" />}
                  </Button>
                </IconTooltip>
              ) : null}
              <IconTooltip label="Historial">
                <Button asChild type="button" variant="ghost" size="icon" aria-label="Historial">
                  <Link href={area.history(data.revision.id)}>
                    <History aria-hidden="true" />
                  </Link>
                </Button>
              </IconTooltip>
              {showChanges && previousRevision ? (
                <>
                  <IconTooltip label={comparing ? "Cerrar la comparación" : "Comparar con la versión anterior"}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Comparar con la versión anterior"
                      aria-pressed={comparing}
                      className={comparing ? "bg-accent text-accent-foreground" : ""}
                      onClick={() => void toggleCompare()}
                    >
                      <GitCompareArrows aria-hidden="true" />
                    </Button>
                  </IconTooltip>
                  {comparing ? (
                    <IconTooltip label={changedFields.size === 0 ? "No hay cambios que resaltar" : highlight ? "Quitar el resaltado" : "Resaltar los cambios"}>
                      <span className="inline-flex" tabIndex={changedFields.size === 0 ? 0 : undefined}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Resaltar cambios"
                          aria-pressed={highlight}
                          disabled={changedFields.size === 0}
                          className={highlight && changedFields.size > 0 ? "bg-accent text-accent-foreground" : ""}
                          onClick={() => setHighlight((value) => !value)}
                        >
                          <Highlighter aria-hidden="true" />
                        </Button>
                      </span>
                    </IconTooltip>
                  ) : null}
                </>
              ) : null}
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
                  {drafts.length > 0 ? `Solicitar corrección (${drafts.length})` : "Solicitar corrección"}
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
            <div className="mx-auto w-full" style={{ maxWidth: `${sheetWidth}px` }}>
              <ReviewCommentNotice comments={correctionComments} />
            </div>
          ) : null}

          {data.previous_comments && !comparing ? (
            <div className="mx-auto w-full" style={{ maxWidth: `${sheetWidth}px` }}>
              <PreviousComments previous={data.previous_comments} />
            </div>
          ) : null}

          {comparing && previousDetail ? (
            <div
              key="compare"
              className="mx-auto grid w-full grid-cols-2 items-start gap-6 animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out motion-reduce:animate-none"
              style={{ maxWidth: `${sheetWidth * 2 + 24}px` }}
            >
              <section className="flex min-w-0 flex-col gap-2" aria-label="Versión anterior">
                <h2 className="text-sm font-medium text-muted-foreground">Versión {previousDetail.revision.number} · anterior</h2>
                <SyllabusDocumentPreview presentation={previousDetail.presentation} sections={previousSections} />
              </section>
              <section ref={setCurrentSection} className="flex min-w-0 flex-col gap-2" aria-label="Versión actual">
                <h2 className="text-sm font-medium text-muted-foreground">Versión {data.revision.number} · actual</h2>
                <SyllabusDocumentPreview presentation={data.presentation} sections={previewSections} changed={highlight ? changedFields : NO_CHANGES} />
              </section>
              <ChangeMarks root={currentSection} />
            </div>
          ) : canReviewCurrent ? (
            <CommentableDocument key="single" onAdd={(comment) => setDrafts((current) => [...current, comment])}>
              <SyllabusDocumentPreview presentation={data.presentation} sections={previewSections} origin={originOf} renderOptions={reviewRenderOptions} fieldNotes={notesOf} />
            </CommentableDocument>
          ) : (
            <SyllabusDocumentPreview key="single" presentation={data.presentation} sections={previewSections} renderOptions={reviewRenderOptions} fieldNotes={notesOf} />
          )}

          <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Solicitar corrección</DialogTitle>
                <DialogDescription>El sílabo vuelve al docente con sus comentarios</DialogDescription>
              </DialogHeader>
              <form id="correction-form" className="flex flex-col gap-4" noValidate onSubmit={correctionForm.handleSubmit(submitCorrection)}>
                {drafts.length > 0 ? (
                  <ol className="flex max-h-60 flex-col gap-2 overflow-y-auto" aria-label="Comentarios">
                    {drafts.map((comment, index) => (
                      <li key={index}>
                        <CommentCard comment={comment} />
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">Para comentar una parte, elija el texto en el sílabo o pulse el campo</p>
                )}
                <Field data-invalid={correctionErrors.length > 0}>
                  <FieldLabel htmlFor="correction-justification">Nota general (opcional)</FieldLabel>
                  <Textarea
                    id="correction-justification"
                    value={correctionJustification}
                    rows={4}
                    placeholder="Ej. Revise los resultados de aprendizaje de la unidad 2"
                    onChange={(event) => correctionForm.setValue("justification", event.target.value)}
                  />
                  <FieldError errors={correctionErrors} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="correction-destination">Después de que el docente corrija</FieldLabel>
                  <Select value={correctionDestination} onValueChange={(value) => setCorrectionDestination(value as "biblioteca" | "coordinacion")}>
                    <SelectTrigger id="correction-destination"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="biblioteca">Revisar de nuevo en Biblioteca</SelectItem>
                        <SelectItem value="coordinacion">Volver directamente a Coordinación</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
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
      <PageFrame title="" description="" loading actionsSkeleton={["w-9", "w-44", "w-64"]} headerClass="syllabus-editor-header" headerWidth={DEFAULT_SHEET_WIDTH} eyebrow={backLink}>
        <LoadingSkeleton variant="preview" />
      </PageFrame>
    )
  }

  return null
}
