"use client"

import { Save } from "lucide-react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export type BankImpact = { field: string; groups: number; careers: number }

const groupsText = (count: number): string => (count === 1 ? "1 grupo" : `${count} grupos`)
const careersText = (count: number): string => (count === 1 ? "1 carrera" : `${count} carreras`)

type TemplateBankImpactDialogProps = {
  impact: readonly BankImpact[] | null
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

/** Before saving a form that takes fields away from the option bank, says which and how many groups lose them. */
export function TemplateBankImpactDialog({ impact, onOpenChange, onConfirm }: TemplateBankImpactDialogProps) {
  return (
    <AlertDialog open={impact !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent data-bank-impact-dialog>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Guardar con cambios en el banco de opciones?</AlertDialogTitle>
          <AlertDialogDescription>Estos grupos dejarán de aparecer en esos campos. Cada Coordinación lo verá señalado en su banco.</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {(impact ?? []).map((item) => (
            <li key={item.field}>
              «{item.field}»: {groupsText(item.groups)} de {careersText(item.careers)}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            <Save data-icon="inline-start" aria-hidden="true" />
            Guardar de todos modos
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
