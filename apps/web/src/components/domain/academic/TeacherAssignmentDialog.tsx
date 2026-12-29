"use client"

import { UserPlus } from "lucide-react"
import type { FormEvent } from "react"
import { createCareerRecord, type TeacherAssignments } from "@/api/career-academics"
import { useInvalidFocus } from "@/components/domain/academic/useInvalidFocus"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { applyApiErrors, errorMap, generalMessage, useSchemaForm } from "@/lib/forms"
import { isPurgeCancelled } from "@/lib/purgeNotice"
import { teacherAssignmentSchema } from "@silabos/shared/schemas/academic"

type TeacherAssignmentDialogProps = {
  options: TeacherAssignments["options"]
  showTrigger?: boolean
  disabled?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
}

type AssignmentField = "user_id" | "parallel_id"

const schema = teacherAssignmentSchema()
const EMPTY_FORM: Record<AssignmentField, string> = { user_id: "", parallel_id: "" }

export function TeacherAssignmentDialog({ options, showTrigger = true, disabled = false, open, onOpenChange, onSaved }: TeacherAssignmentDialogProps) {
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const assignment = useSchemaForm(schema, { defaultValues: EMPTY_FORM })
  const saving = assignment.formState.isSubmitting
  const errors = errorMap(assignment.formState.errors)
  const failure = generalMessage(assignment.formState.errors, Object.keys(EMPTY_FORM))
  const userId = String(assignment.watch("user_id") ?? "")
  const parallelId = String(assignment.watch("parallel_id") ?? "")
  const { form: formElement, focusInvalid } = useInvalidFocus()
  useOpened(isOpen, () => assignment.reset(EMPTY_FORM))

  const choose = (key: AssignmentField, value: string): void => {
    assignment.setValue(key, value)
    assignment.clearErrors(key)
  }

  const submit = async (event: FormEvent<HTMLFormElement>, close: () => void): Promise<void> => {
    event.preventDefault()
    if (disabled) return
    assignment.clearErrors()
    await assignment.handleSubmit(async () => {
      try {
        const result = await createCareerRecord("asignacion_docente", { user_id: userId, parallel_id: parallelId })
        onSaved?.(result.message)
        close()
      } catch (reason) {
        if (!isPurgeCancelled(reason)) applyApiErrors(assignment.setError, reason, { fallback: "No se pudo asignar el docente" })
      }
    })(event)
    focusInvalid()
  }

  return (
    <FormModal
      open={isOpen}
      onOpenChange={setOpen}
      disabled={disabled}
      triggerLabel="Asignar docente"
      title="Asignar docente"
      description="Elija quién elabora el sílabo del paralelo"
      showTrigger={showTrigger}
    >
      {({ close }) => (
        <form ref={formElement} className="contents" onSubmit={(event) => void submit(event, close)} noValidate>
          <FieldGroup>
            {failure ? <FeedbackAlert message={failure} /> : null}
            <Field data-invalid={Boolean(errors.user_id)}>
              <FieldLabel htmlFor="teacher-user" required>
                Docente
              </FieldLabel>
              <Select value={userId} onValueChange={(value) => choose("user_id", value)} required>
                <SelectTrigger id="teacher-user">
                  <SelectValue placeholder="Seleccione un docente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {options.teacherUsers.map((teacher) => (
                      <SelectItem key={teacher.id} value={teacher.id}>
                        {teacher.name} · {teacher.email}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError errors={errors.user_id} />
            </Field>
            <Field data-invalid={Boolean(errors.parallel_id)}>
              <FieldLabel htmlFor="teacher-parallel" required>
                Materia y paralelo
              </FieldLabel>
              <Select value={parallelId} onValueChange={(value) => choose("parallel_id", value)} required>
                <SelectTrigger id="teacher-parallel">
                  <SelectValue placeholder="Seleccione un paralelo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {options.parallels.map((parallel) => (
                      <SelectItem key={parallel.id} value={parallel.id}>
                        {parallel.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Si el paralelo tiene un sílabo, se eliminará y el docente deberá elaborarlo desde el inicio</FieldDescription>
              <FieldError errors={errors.parallel_id} />
            </Field>
            <FormDialogActions close={close} processing={saving} icon={UserPlus} label="Asignar docencia" />
          </FieldGroup>
        </form>
      )}
    </FormModal>
  )
}
