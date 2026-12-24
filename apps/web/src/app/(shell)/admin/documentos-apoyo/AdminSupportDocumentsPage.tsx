"use client"

import { FileText, ListX, Pencil, Plus } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { deleteSupportDocumentType, institutionalFilePath, type StoredSupportDocument, type SupportDocumentType, type SupportDocumentTypes } from "@/api/support-documents"
import { SupportDocumentFile } from "@/components/domain/academic/SupportDocumentFile"
import { pollWhileReading } from "@/components/domain/academic/supportDocumentStage"
import { SupportDocumentTitle } from "@/components/domain/academic/SupportDocumentTitle"
import { EmptyState } from "@/components/domain/EmptyState"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { SupportDocumentTypesSkeleton } from "@/components/domain/loading/SupportDocumentsLoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { restoreFocus } from "@/lib/focusReturn"
import { queryErrorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"
import { supportDocumentKeys, supportDocumentTypesQuery } from "@/queries/supportDocuments"
import { SupportDocumentTypeDialog } from "./SupportDocumentTypeDialog"

const careersText = (count: number): string => `${count} ${count === 1 ? "carrera" : "carreras"}`

const uploadedText = ({ careers, files }: SupportDocumentType, total: number): string => {
  const inactive = files - careers
  return `Subido en ${careers} de ${careersText(total)}${inactive > 0 ? ` y en ${inactive} ${inactive === 1 ? "inactiva" : "inactivas"}` : ""}`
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
  const pencil = useRef<HTMLButtonElement>(null)

  const edit = (type: SupportDocumentType | null): void => {
    setEditing(type)
    setFormOpen(true)
  }

  const change = async (typeId: string, document: StoredSupportDocument | null): Promise<void> => {
    await queryClient.cancelQueries({ queryKey: supportDocumentKeys.types() })
    queryClient.setQueryData(supportDocumentKeys.types(), (current: SupportDocumentTypes | undefined) => current && { ...current, data: current.data.map((type) => (type.id === typeId ? { ...type, document } : type)) })
  }

  const askRemoval = (type: SupportDocumentType): void => {
    setFormOpen(false)
    setRemoveError(null)
    setRemovingId(type.id)
    void query.refetch()
  }

  const closeRemoval = (): void => {
    setRemovingId(null)
    restoreFocus(pencil.current)
  }

  const remove = async (): Promise<void> => {
    if (removing === null) return
    setProcessing(true)
    setRemoveError(null)
    try {
      const { message } = await deleteSupportDocumentType(removing.id)
      await queryClient.invalidateQueries({ queryKey: supportDocumentKeys.all })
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
      size="wide"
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
        <EmptyState icon={FileText} title="Todavía no se pide ningún documento" />
      ) : (
        <Card data-tour="support-document-types" className="gap-0 px-(--card-spacing) py-2">
          <ul aria-label="Documentos que se piden" className="@container divide-y">
            {types.map((type) => {
              const inputId = `support-type-${type.id}`
              return (
                <li key={type.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] @2xl:gap-x-6">
                  <SupportDocumentTitle entry={type} editable={type.institutional} inputId={type.institutional ? inputId : undefined} />
                  <div className="col-span-2 row-start-2 min-w-0 @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1">
                    {type.institutional ? (
                      <SupportDocumentFile entry={type} filePath={institutionalFilePath(type.id)} inputId={inputId} onChange={(document) => change(type.id, document)} />
                    ) : (
                      <p className="text-sm text-muted-foreground">{uploadedText(type, query.data?.careers ?? 0)}</p>
                    )}
                  </div>
                  <IconTooltip label="Editar">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      className="col-start-2 row-start-1 self-start @2xl:col-start-3 @2xl:self-center"
                      aria-label={`Editar ${type.name}`}
                      onClick={(event) => {
                        pencil.current = event.currentTarget
                        edit(type)
                      }}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                  </IconTooltip>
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
