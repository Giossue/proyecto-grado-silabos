"use client"

import { IconMailCheck, IconUserCheck, IconUserMinus } from "@tabler/icons-react"
import { DialogActions, type DialogAction } from "@/components/domain/DialogActions"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NAME_PARTS, splitName } from "@/lib/personName"

type CareerTeacher = { id: string; name: string; email: string; pending_activation: boolean; invitation_expired: boolean; active: boolean }

type CareerTeacherEditDialogProps = {
  teacher: CareerTeacher
  removeDisabled?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onRemove: () => void
  onReactivate: () => void
  onResend: () => void
}

export function CareerTeacherEditDialog({ teacher, removeDisabled, open, onOpenChange, onRemove, onReactivate, onResend }: CareerTeacherEditDialogProps) {
  const actions: DialogAction[] = teacher.active
    ? [
        ...(teacher.pending_activation && teacher.invitation_expired ? [{ key: "resend", label: "Reenviar invitación", icon: IconMailCheck }] : []),
        {
          key: "remove",
          label: "Desactivar",
          icon: IconUserMinus,
          destructive: true,
          disabled: removeDisabled,
          disabledReason: "No se puede desactivar mientras el proceso de sílabos esté en curso",
        },
      ]
    : [{ key: "reactivate", label: "Reactivar", icon: IconUserCheck }]
  const run: Record<string, () => void> = { resend: onResend, remove: onRemove, reactivate: onReactivate }
  const parts = splitName(teacher.name)

  return (
    <FormModal open={open} onOpenChange={onOpenChange} triggerLabel="Docente" title="Docente" description="Datos del docente en su carrera" showTrigger={false}>
      {({ close }) => (
        <form onSubmit={(event) => event.preventDefault()}>
          <FieldGroup>
            <div className="grid grid-cols-2 items-start gap-4">
              {NAME_PARTS.map((part) => (
                <Field key={part.key}>
                  <FieldLabel htmlFor={`career-teacher-${part.key}-${teacher.id}`}>{part.label}</FieldLabel>
                  <Input id={`career-teacher-${part.key}-${teacher.id}`} value={parts[part.key]} readOnly disabled />
                </Field>
              ))}
            </div>
            <Field>
              <FieldLabel htmlFor={`career-teacher-email-${teacher.id}`}>Correo institucional</FieldLabel>
              <Input id={`career-teacher-email-${teacher.id}`} value={teacher.email} type="email" readOnly disabled />
              <FieldDescription>Para corregir el nombre o el correo, solicítelo a Administración</FieldDescription>
            </Field>
            <FormDialogActions
              close={close}
              closeOnly
              secondary={<DialogActions actions={actions} onSelect={(key) => run[key]?.()} />}
            />
          </FieldGroup>
        </form>
      )}
    </FormModal>
  )
}
