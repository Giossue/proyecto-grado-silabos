"use client"

import { Trash2 } from "lucide-react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

type TemplateRemoveDialogProps = {
  open: boolean
  what: "la pregunta" | "la sección"
  name: string
  questions?: number
  inDocument?: number
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

const documentWarning = (total: number, used: number): string => {
  if (used === 0) return ""
  const which = used === total ? (used === 1 ? "Está" : "Están") : used === 1 ? "Una de ellas está" : `${used} de ellas están`
  return `${which} en el documento de Word: ${used === 1 ? "su celda saldrá vacía" : "sus celdas saldrán vacías"} en el PDF y deberá quitar ${used === 1 ? "ese campo" : "esos campos"} del Word para volver a guardarlo. `
}

export function TemplateRemoveDialog({ open, what, name, questions = 0, inDocument = 0, onOpenChange, onConfirm }: TemplateRemoveDialogProps) {
  const which = what === "la sección" ? ["su pregunta", `sus ${questions} preguntas`] : ["la pregunta que muestra", `las ${questions} preguntas que muestra`]
  const lost = questions === 0 ? "" : questions === 1 ? `También se eliminará ${which[0]}. ` : `También se eliminarán ${which[1]}. `

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent data-remove-dialog>
        <AlertDialogHeader>
          <AlertDialogTitle>{name ? `¿Eliminar ${what} «${name}»?` : `¿Eliminar ${what}?`}</AlertDialogTitle>
          <AlertDialogDescription>{lost}{documentWarning(what === "la sección" ? questions : questions + 1, inDocument)}Puede recuperarla con Ctrl+Z</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
