"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { DatePicker } from "@/components/DatePicker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { useOpened } from "@/composables/useModelOpen"
import { defaultSigningDate, isSigningDateValid, type PeriodDates } from "@/lib/signingDate"

type SigningDateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  /** Nombre de la fecha: «Fecha de revisión», «Fecha de verificación». */
  label: string
  confirmLabel: string
  icon: ReactNode
  period?: PeriodDates | null
  busy?: boolean
  onConfirm: (date: string) => void
}

/** Para decidir sin firmar (la firma ya está en el sílabo): pide solo la fecha, la misma que pide la ventana de firma. */
export function SigningDateDialog({ open, onOpenChange, title, description, label, confirmLabel, icon, period, busy = false, onConfirm }: SigningDateDialogProps) {
  const today = useInstitutionToday()
  const [date, setDate] = useState(() => defaultSigningDate(today, period))
  useOpened(open, () => setDate(defaultSigningDate(today, period)))

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="signing-date-only" required>
            {label}
          </FieldLabel>
          <DatePicker id="signing-date-only" required value={date} onValueChange={setDate} minValue={period?.starts_on} maxValue={period?.ends_on} disabled={busy} />
        </Field>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={busy}>
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" disabled={busy || !isSigningDateValid(date, period)} onClick={() => onConfirm(date)}>
            {busy ? <Spinner data-icon="inline-start" /> : icon}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
