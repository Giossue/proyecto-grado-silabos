"use client"

import { FileText } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { type SupportDocument } from "@/api/support-documents"
import { openSupportDocument } from "@/components/domain/academic/supportDocumentViewer"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EmptyState } from "@/components/domain/EmptyState"
import { Spinner } from "@/components/ui/spinner"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { teacherSupportDocumentsQuery } from "@/queries/supportDocuments"

export function useSupportDocuments(): { documents: SupportDocument[]; refresh: () => void } {
  const query = useQuery(teacherSupportDocumentsQuery())
  return { documents: query.data?.data ?? [], refresh: () => void query.refetch() }
}

type SupportDocumentsDialogProps = { documents: SupportDocument[]; open: boolean; onOpenChange: (open: boolean) => void }

export function SupportDocumentsDialog({ documents, open, onOpenChange }: SupportDocumentsDialogProps) {
  const [busyId, setBusyId] = useState<string | null>(null)

  const view = async (document: SupportDocument): Promise<void> => {
    if (busyId) return
    setBusyId(document.id)
    const opening = openSupportDocument(document)
    onOpenChange(false)
    try {
      await opening
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Documentos de apoyo</DialogTitle>
            <DialogDescription>Documentación de apoyo para la elaboración del sílabo</DialogDescription>
          </DialogHeader>
          {documents.length === 0 ? (
            <EmptyState bare title="No hay documentos compartidos" />
          ) : (
            <ul className="flex flex-col divide-y rounded-md border">
              {documents.map((document) => (
                <li key={document.id} className="flex items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 justify-start gap-3 rounded-none px-3 py-2.5 text-left font-normal whitespace-normal"
                    aria-label={`Abrir ${document.title}`}
                    disabled={busyId !== null}
                    onClick={() => void view(document)}
                  >
                    {busyId === document.id ? <Spinner className="size-4 shrink-0" /> : <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{document.title}</span>
                      <span className="text-xs text-muted-foreground">Actualizado el {formatDateDisplay(document.uploaded_at)}</span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cerrar
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
  )
}
