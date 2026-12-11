"use client"

import { Trash2 } from "lucide-react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

type TemplateRemoveDialogProps = {
  open: boolean
  what: "la pregunta" | "la sección"
  name: string
  questions?: number
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function TemplateRemoveDialog({ open, what, name, questions = 0, onOpenChange, onConfirm }: TemplateRemoveDialogProps) {
  const which = what === "la sección" ? ["su pregunta", `sus ${questions} preguntas`] : ["la pregunta que muestra", `las ${questions} preguntas que muestra`]
  const lost = questions === 0 ? "" : questions === 1 ? `También se eliminará ${which[0]}. ` : `También se eliminarán ${which[1]}. `

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent data-remove-dialog>
        <AlertDialogHeader>
          <AlertDialogTitle>{name ? `¿Eliminar ${what} «${name}»?` : `¿Eliminar ${what}?`}</AlertDialogTitle>
          <AlertDialogDescription>{lost}Puede recuperarla con Ctrl+Z</AlertDialogDescription>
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
