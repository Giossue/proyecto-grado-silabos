"use client"

import { useMemo } from "react"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { ResponseOptionsEditor } from "@/components/domain/syllabus/ResponseOptionsEditor"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { TEACHER_CAN_EDIT, TEACHER_OPTION_KINDS, type TeacherChoice, type TeacherOptionKind, type ResponseOption } from "@silabos/shared/lib/responseKinds"

type TeacherChoiceEditorProps = {
  id: string
  value: TeacherChoice
  onValueChange: (value: TeacherChoice) => void
  disabled?: boolean
}

const NO_OPTIONS = "ninguna"
const KINDS = [{ value: NO_OPTIONS, label: "Sin opciones" }, ...TEACHER_OPTION_KINDS.map((entry) => ({ value: entry.kind, label: entry.label }))]

export function TeacherChoiceEditor({ id, value, onValueChange, disabled = false }: TeacherChoiceEditorProps) {
  const options = value.options
  const titles = options?.options.join("\n") ?? ""
  const rows = useMemo<ResponseOption[]>(() => (titles === "" ? [] : titles.split("\n").map((title, index) => ({ const: `o${index + 1}`, title }))), [titles])
  const toggleId = `${id}-docente`

  const chooseKind = (kind: string): void => {
    if (kind === NO_OPTIONS) onValueChange({ locked: false, options: null })
    else onValueChange({ locked: false, options: { kind: kind as TeacherOptionKind, options: options?.options ?? [] } })
  }

  return (
    <div className="flex flex-col gap-3" data-tour="career-teacher-choice">
      <Field orientation="horizontal">
        <Switch id={toggleId} checked={!value.locked} disabled={disabled} onCheckedChange={(open) => onValueChange({ locked: !open, options: null })} />
        <FieldContent>
          <FieldLabel htmlFor={toggleId} className="font-normal">
            {TEACHER_CAN_EDIT}
          </FieldLabel>
          {value.locked ? <FieldDescription>El docente verá este texto sin poder cambiarlo.</FieldDescription> : null}
        </FieldContent>
      </Field>
      {value.locked ? null : (
        <div className="flex flex-col gap-2">
          <ChoiceGroup label="Opciones para el docente" value={options?.kind ?? NO_OPTIONS} options={KINDS} disabled={disabled} onValueChange={chooseKind} />
          {options ? (
            <>
              <p className="text-sm text-muted-foreground">El docente pega la opción en su texto y la puede cambiar.</p>
              <ResponseOptionsEditor
                label="Opciones para el docente"
                value={rows}
                disabled={disabled}
                onValueChange={(next) => onValueChange({ locked: false, options: { kind: options.kind, options: next.map((row) => row.title) } })}
              />
            </>
          ) : null}
        </div>
      )}
    </div>
  )
}
