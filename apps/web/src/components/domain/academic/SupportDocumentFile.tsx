"use client"

import { Eye, FileText, RefreshCw, Trash2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { deleteSupportDocument, uploadSupportDocument, type StoredSupportDocument, type SupportDocumentEntry } from "@/api/support-documents"
import { SupportDocumentDownloadButton } from "@/components/domain/academic/SupportDocumentDownloadButton"
import { openSupportDocument, supportDocumentSize } from "@/components/domain/academic/supportDocumentViewer"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"

const MAX_BYTES = 20 * 1024 * 1024

const failureOf = (reason: unknown, fallback: string): string =>
  withoutFinalPeriod(reason instanceof ApiError ? (Object.values(reason.errors)[0]?.[0] ?? reason.message) : fallback)

type SupportDocumentFileProps = {
  entry: SupportDocumentEntry
  filePath: string | null
  inputId: string
  onChange: (document: StoredSupportDocument | null) => Promise<void>
}

const DROPZONE = "[data-file-dropzone]"
const VIEW = "[data-document-view]"

export function SupportDocumentFile({ entry, filePath, inputId, onChange }: SupportDocumentFileProps) {
  const { document, name, institutional } = entry
  const [sending, setSending] = useState<File | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const nextFocus = useRef<string | null>(null)

  useEffect(() => {
    const target = nextFocus.current === null ? null : box.current?.querySelector<HTMLButtonElement>(nextFocus.current)
    if (!target || target.disabled) return
    nextFocus.current = null
    target.focus()
  })

  const keepFocusOn = (target: string): void => {
    const { activeElement, body } = window.document
    if (activeElement === body || box.current?.contains(activeElement)) nextFocus.current = target
  }

  const toggleReplacing = (value: boolean): void => {
    keepFocusOn(value ? DROPZONE : VIEW)
    setReplacing(value)
    setError(null)
  }

  const upload = async (file: File | null): Promise<void> => {
    if (file === null || filePath === null) return
    setSending(file)
    setError(null)
    try {
      const { document: stored, message } = await uploadSupportDocument(filePath, file)
      await onChange(stored)
      keepFocusOn(VIEW)
      setReplacing(false)
      toast.success(withoutFinalPeriod(message))
    } catch (reason) {
      keepFocusOn(DROPZONE)
      setError(failureOf(reason, "No se pudo subir el documento"))
    } finally {
      setSending(null)
    }
  }

  const remove = async (): Promise<void> => {
    if (filePath === null) return
    setRemoving(true)
    setRemoveError(null)
    try {
      const { message } = await deleteSupportDocument(filePath)
      await onChange(null)
      setAsking(false)
      toast.success(withoutFinalPeriod(message))
    } catch (reason) {
      setRemoveError(failureOf(reason, "No se pudo eliminar el documento"))
    } finally {
      setRemoving(false)
    }
  }

  const view = async (): Promise<void> => {
    if (document === null) return
    setOpening(true)
    try {
      await openSupportDocument(document)
    } finally {
      setOpening(false)
    }
  }

  const dialog = (
    <Dialog open={asking} onOpenChange={setAsking}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (document !== null) return
          event.preventDefault()
          box.current?.querySelector<HTMLElement>(DROPZONE)?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Eliminar el archivo de «{name}»</DialogTitle>
          <DialogDescription>{institutional ? "Los docentes de todas las carreras dejarán de verlo" : "Los docentes dejarán de verlo"}</DialogDescription>
        </DialogHeader>
        {removeError ? <FeedbackAlert message={removeError} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" disabled={removing} onClick={() => void remove()}>
            {removing ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" aria-hidden="true" />}
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  if (filePath !== null && (document === null || replacing)) {
    return (
      <Field ref={box} data-invalid={Boolean(error)}>
        <FileDropzone
          value={sending}
          onValueChange={(file) => void upload(file)}
          onValidationError={setError}
          inputId={inputId}
          name={name}
          maxBytes={MAX_BYTES}
          disabled={sending !== null}
          invalid={Boolean(error)}
          state={sending ? "uploading" : "idle"}
          hint="PDF de hasta 20 MB"
        />
        {error ? <FieldError role="alert" errors={[error]} /> : null}
        {replacing && sending === null ? (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => toggleReplacing(false)}
            >
              <X data-icon="inline-start" aria-hidden="true" />
              Cancelar
            </Button>
          </div>
        ) : null}
        {dialog}
      </Field>
    )
  }

  if (document === null) return <p className="text-muted-foreground">Administración todavía no lo sube</p>

  return (
    <div ref={box} className="flex min-w-0 flex-col gap-3">
      <Attachment className="w-full">
        <AttachmentMedia>
          <FileText aria-hidden="true" />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{document.file_name}</AttachmentTitle>
          <AttachmentDescription>{`${supportDocumentSize(document.size)} · Subido el ${formatDateDisplay(document.uploaded_at, { dateStyle: "medium" })}`}</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" aria-label={`Ver ${name}`} data-document-view="" disabled={opening} onClick={() => void view()}>
          {opening ? <Spinner data-icon="inline-start" /> : <Eye data-icon="inline-start" aria-hidden="true" />}
          Ver
        </Button>
        <SupportDocumentDownloadButton document={document} />
        {filePath !== null ? (
          <>
            <Button type="button" variant="outline" size="sm" aria-label={`Actualizar ${name}`} onClick={() => toggleReplacing(true)}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Actualizar
            </Button>
            <Button
              type="button"
              variant="destructive-outline"
              size="sm"
              aria-label={`Eliminar ${name}`}
              onClick={() => {
                setRemoveError(null)
                setAsking(true)
              }}
            >
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Eliminar
            </Button>
          </>
        ) : null}
      </div>
      {dialog}
    </div>
  )
}
