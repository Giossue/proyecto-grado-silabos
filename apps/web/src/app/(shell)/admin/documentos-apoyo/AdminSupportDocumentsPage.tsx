"use client"

import { ListX, Pencil, Plus } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { deleteSupportDocumentType, institutionalFilePath, type StoredSupportDocument, type SupportDocumentType, type SupportDocumentTypes } from "@/api/support-documents"
import { SupportDocumentFile } from "@/components/domain/academic/SupportDocumentFile"
import { pollWhileReading } from "@/components/domain/academic/supportDocumentStage"
import { SupportDocumentTitle } from "@/components/domain/academic/SupportDocumentTitle"
import { EmptyState } from "@/components/domain/EmptyState"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { SupportDocumentTypesSkeleton } from "@/components/domain/loading/SupportDocumentsLoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { captureFocusOrigin, restoreFocus } from "@/lib/focusReturn"
import { queryErrorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"
import { notificationKeys } from "@/queries/notifications"
import { supportDocumentKeys, supportDocumentTypesQuery } from "@/queries/supportDocuments"
import { SupportDocumentTypeDialog } from "./SupportDocumentTypeDialog"

const careersText = (count: number): string => `${count} ${count === 1 ? "carrera" : "carreras"}`

const uploadedText = ({ careers, files }: SupportDocumentType, total: number): string => {
  const inactive = files - careers
  return `Subido en ${careers} de ${careersText(total)}${inactive > 0 ? ` y en ${inactive} ${inactive === 1 ? "inactiva" : "inactivas"}` : ""}`
}

function UploadProgress({ type, total }: { type: SupportDocumentType; total: number }) {
  const complete = total > 0 && type.careers >= total
  return (
    <div className="flex min-w-0 flex-1 items-center gap-4">
      <Progress
        aria-label={`Carreras con «${type.name}»`}
        getValueLabel={() => `${type.careers} de ${careersText(total)}`}
        className="h-2.5 min-w-0 flex-1 bg-secondary"
        value={type.careers}
        max={total}
        tone={complete ? "success" : "default"}
      />
      <p className="w-28 shrink-0 text-sm text-muted-foreground @2xl:w-48">{uploadedText(type, total)}</p>
    </div>
  )
}

const removalText = ({ institutional, document, files }: SupportDocumentType): string => {
  if (institutional) return document === null ? "Coordinación y los docentes dejarán de verlo" : "También se elimina su archivo, en todas las carreras"
  return files === 0 ? "Coordinación dejará de verlo" : `También se eliminan los archivos de ${careersText(files)}`
}

export default function AdminSupportDocumentsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({ ...supportDocumentTypesQuery(), refetchInterval: (current) => pollWhileReading(current.state.data?.data) })
  const loadError = queryErrorMessage(query, "No se pudo cargar la lista de documentos")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SupportDocumentType | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const types = query.data?.data
  const removing = types?.find((type) => type.id === removingId) ?? null
  const shown = useShownWhileClosing(removing)
  const menu = useRef<HTMLElement>(null)

  const edit = (type: SupportDocumentType | null): void => {
    menu.current = captureFocusOrigin()
    setEditing(type)
    setFormOpen(true)
  }

  const change = async (typeId: string, document: StoredSupportDocument | null): Promise<void> => {
    await queryClient.cancelQueries({ queryKey: supportDocumentKeys.types() })
    queryClient.setQueryData(supportDocumentKeys.types(), (current: SupportDocumentTypes | undefined) => current && { ...current, data: current.data.map((type) => (type.id === typeId ? { ...type, document } : type)) })
    void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() })
  }

  const askRemoval = (type: SupportDocumentType): void => {
    setFormOpen(false)
    setRemoveError(null)
    setRemovingId(type.id)
    void query.refetch()
  }

  const closeRemoval = (): void => {
    setRemovingId(null)
    restoreFocus(menu.current)
  }

  const remove = async (): Promise<void> => {
    if (removing === null) return
    setProcessing(true)
    setRemoveError(null)
    try {
      const { message } = await deleteSupportDocumentType(removing.id)
      await queryClient.invalidateQueries({ queryKey: supportDocumentKeys.all })
      void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() })
      closeRemoval()
      toast.success(withoutFinalPeriod(message))
    } catch (reason) {
      setRemoveError(reason instanceof ApiError ? reason.message : "No se pudo quitar el documento")
    } finally {
      setProcessing(false)
    }
  }

  return (
    <PageFrame
      title="Documentos de apoyo"
      size="standard"
      actions={
        <Button type="button" onClick={() => edit(null)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar documento
        </Button>
      }
    >
      {types === undefined ? (
        loadError ? (
          <LoadErrorState message={loadError} onRetry={() => void query.refetch()} />
        ) : (
          <SupportDocumentTypesSkeleton />
        )
      ) : types.length === 0 ? (
        <EmptyState title="No hay documentos requeridos" description="Agregue el primero con «Agregar documento»" />
      ) : (
        <Card data-tour="support-document-types" className="gap-0 px-(--card-spacing) py-2">
          <ul aria-label="Documentos requeridos" className="@container divide-y">
            {types.map((type) => {
              const inputId = `support-type-${type.id}`
              return (
                <li key={type.id} className="grid items-center gap-3 py-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:gap-6">
                  <SupportDocumentTitle entry={type} editable={type.institutional} inputId={type.institutional ? inputId : undefined} />
                  {type.institutional ? (
                    <SupportDocumentFile entry={type} filePath={institutionalFilePath(type.id)} inputId={inputId} onChange={(document) => change(type.id, document)} onEdit={() => edit(type)} />
                  ) : (
                    <div className="flex items-center gap-4 @2xl:gap-6">
                      <UploadProgress type={type} total={query.data?.careers ?? 0} />
                      <TableActionsMenu label={`Acciones para ${type.name}`}>
                        <DropdownMenuItem onSelect={() => edit(type)}>
                          <Pencil aria-hidden="true" />
                          Editar
                        </DropdownMenuItem>
                      </TableActionsMenu>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <SupportDocumentTypeDialog type={editing} open={formOpen} onOpenChange={setFormOpen} onRemove={askRemoval} />

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) closeRemoval()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quitar «{shown?.name}» de la lista</DialogTitle>
            <DialogDescription>{shown ? removalText(shown) : ""}</DialogDescription>
          </DialogHeader>
          {removeError ? <FeedbackAlert message={removeError} /> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" disabled={processing} onClick={() => void remove()}>
              {processing ? <Spinner data-icon="inline-start" /> : <ListX data-icon="inline-start" aria-hidden="true" />}
              Quitar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFrame>
  )
}
