"use client"

import { Download, Eye, FileText, Pencil, RefreshCw, Trash2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { deleteSupportDocument, uploadSupportDocument, type StoredSupportDocument, type SupportDocumentEntry } from "@/api/support-documents"
import { stageDisplay } from "@/components/domain/academic/supportDocumentStage"
import { openSupportDocument, saveSupportDocument, supportDocumentSize } from "@/components/domain/academic/supportDocumentViewer"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { Attachment, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle, AttachmentTrigger } from "@/components/ui/attachment"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Field, FieldError } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { highlightBoxClass } from "@/lib/rowActivation"
import { toast } from "@/lib/toast"
import { cn, withoutFinalPeriod } from "@/lib/utils"

const MAX_BYTES = 5 * 1024 * 1024

const failureOf = (reason: unknown, fallback: string): string =>
  withoutFinalPeriod(reason instanceof ApiError ? (Object.values(reason.errors)[0]?.[0] ?? reason.message) : fallback)

type SupportDocumentFileProps = {
  entry: SupportDocumentEntry
  filePath: string | null
  inputId: string
  onChange: (document: StoredSupportDocument | null) => Promise<void>
  onEdit?: () => void
}

const DROPZONE = "[data-file-dropzone]"
const VIEW = "[data-document-view]"
const MENU = "[data-table-actions]"

export function SupportDocumentFile({ entry, filePath, inputId, onChange, onEdit }: SupportDocumentFileProps) {
  const { document, name, institutional } = entry
  const [sending, setSending] = useState<File | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [fetching, setFetching] = useState(false)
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
    nextFocus.current = value ? DROPZONE : MENU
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

  const fetchFile = async (deliver: (document: StoredSupportDocument) => Promise<void>): Promise<void> => {
    if (document === null || fetching) return
    setFetching(true)
    try {
      await deliver(document)
    } finally {
      setFetching(false)
    }
  }

  const dialog = (
    <Dialog open={asking} onOpenChange={setAsking}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          box.current?.querySelector<HTMLElement>(document === null ? DROPZONE : MENU)?.focus()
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

  if (document === null && filePath === null) return <p className="text-muted-foreground">Administración todavía no lo sube</p>

  const choosing = filePath !== null && (document === null || replacing)
  const menu = (
    <TableActionsMenu key={choosing ? "choosing" : "stored"} label={`Acciones para ${name}`}>
      {choosing ? null : (
        <>
          <DropdownMenuItem onSelect={() => void fetchFile(openSupportDocument)}>
            <Eye aria-hidden="true" />
            Ver
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void fetchFile(saveSupportDocument)}>
            <Download aria-hidden="true" />
            Descargar
          </DropdownMenuItem>
          {filePath !== null ? (
            <DropdownMenuItem onSelect={() => toggleReplacing(true)}>
              <RefreshCw aria-hidden="true" />
              Actualizar
            </DropdownMenuItem>
          ) : null}
        </>
      )}
      {onEdit ? (
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil aria-hidden="true" />
          Editar
        </DropdownMenuItem>
      ) : null}
      {choosing || filePath === null ? null : (
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            setRemoveError(null)
            setAsking(true)
          }}
        >
          <Trash2 aria-hidden="true" />
          Eliminar
        </DropdownMenuItem>
      )}
    </TableActionsMenu>
  )

  return (
    <div ref={box} className={cn("min-w-0", onEdit && "flex items-center gap-4 @2xl:gap-6")}>
      {document === null || choosing ? (
        <Field data-invalid={Boolean(error)} className="min-w-0 flex-1">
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
            hint="PDF de hasta 5 MB"
          />
          {error ? <FieldError role="alert" errors={[error]} /> : null}
          {replacing && sending === null ? (
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => toggleReplacing(false)}>
                <X data-icon="inline-start" aria-hidden="true" />
                Cancelar
              </Button>
            </div>
          ) : null}
        </Field>
      ) : (
        <div className="@container min-w-0 flex-1">
          <Attachment className={cn(highlightBoxClass, "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] gap-y-1 pr-2 focus-within:outline-none has-[>a,>button]:hover:bg-card @md:grid-cols-[auto_minmax(0,1fr)_auto_auto]")}>
            <AttachmentMedia className="row-span-2 self-start @md:row-span-1">{fetching ? <Spinner /> : <FileText aria-hidden="true" />}</AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle className="transition-colors group-hover/attachment:text-primary-readable">{document.file_name}</AttachmentTitle>
              <AttachmentDescription>{`${supportDocumentSize(document.size)} · Subido el ${formatDateDisplay(document.uploaded_at, { dateStyle: "medium" })}`}</AttachmentDescription>
            </AttachmentContent>
            <AttachmentTrigger type="button" aria-label={`Ver ${name}`} data-document-view="" className="focus-ring rounded-[inherit]" onClick={() => void fetchFile(openSupportDocument)} />
            <AttachmentActions className="col-start-2 row-start-2 justify-self-start @md:col-start-3 @md:row-start-1">
              <StatusBadge {...stageDisplay(document, filePath !== null)} />
            </AttachmentActions>
            {onEdit ? null : <AttachmentActions className="col-start-3 row-start-1 @md:col-start-4">{menu}</AttachmentActions>}
          </Attachment>
        </div>
      )}
      {onEdit ? menu : null}
      {dialog}
    </div>
  )
}
