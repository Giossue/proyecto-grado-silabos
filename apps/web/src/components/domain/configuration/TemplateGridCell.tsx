"use client"

import { useId } from "react"
import { newRowKey, type ChosenRow } from "@/components/domain/configuration/templateGrid"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { hasOptions, NEW_OPTION, questionTypeOf, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { FREE_TEXT_KIND, NUMBER_KIND, RESPONSE_HELP_LENGTH, responseRequired, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { MAX_ROWS, ROW_NAME, type RowRepeat } from "@silabos/shared/lib/responseTable"

type TemplateGridCellProps = {
  answer: ResponseAttrs | null
  count: number
  row: ChosenRow | null
  disabled: boolean
  onText: () => void
  onAnswer: (attrsOf: (current: ResponseAttrs | null) => ResponseAttrs) => void
  onRepeat: (repeat: RowRepeat | null) => void
}

const TYPES = ["corta", "parrafo", "lista", "desplegable", "casillas", "numero", "fecha"].map((id) => QUESTION_TYPES.find((type) => type.id === id)!)
const MARKERS: Record<string, OptionMarker> = { desplegable: "radio", casillas: "check" }

const typeOf = (answer: ResponseAttrs): QuestionType => {
  const id = questionTypeOf(answer)?.id
  return TYPES.find((type) => type.id === (id === "opciones" ? "desplegable" : id)) ?? TYPES[0]!
}

const asType = (type: QuestionType, current: ResponseAttrs | null): ResponseAttrs => ({
  kind: type.kind!,
  options: !hasOptions(type) ? [] : current?.options.length ? current.options : [NEW_OPTION],
  value: null,
  required: current?.required,
  help: current?.help,
  ...(type.display ? { display: type.display } : {}),
  ...(type.kind === FREE_TEXT_KIND ? { singleLine: Boolean(type.singleLine), ...(type.singleLine ? {} : { format: false }) } : {}),
})

const CONTENTS = [
  { value: "texto", label: "Texto fijo" },
  { value: "docente", label: "Lo llena el docente" },
] as const

const ROW_NAME_LENGTH = 40
const countOf = (text: string): number | undefined => Math.min(Number(text.replace(/\D/g, "")), MAX_ROWS) || undefined

function GridRow({ row, disabled, onRepeat }: { row: ChosenRow; disabled: boolean; onRepeat: (repeat: RowRepeat | null) => void }) {
  const id = useId()
  const { repeat, merged } = row
  const wrong = repeat?.min !== undefined && repeat.max !== undefined && repeat.min > repeat.max
  const change = (settings: Partial<RowRepeat>): void => {
    const next = { ...repeat!, ...settings }
    onRepeat({ id: next.id, ...(next.name ? { name: next.name } : {}), ...(next.min ? { min: next.min } : {}), ...(next.max ? { max: next.max } : {}) })
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 border-t pt-4" data-grid-row>
      <Field orientation="horizontal" className="w-fit">
        <Switch id={`${id}-repeat`} checked={repeat !== null} disabled={disabled || (merged && repeat === null)} data-grid-repeat onCheckedChange={(on) => onRepeat(on ? { id: newRowKey() } : null)} />
        <FieldContent>
          <FieldLabel htmlFor={`${id}-repeat`}>El docente puede agregar más filas como esta</FieldLabel>
          {merged && repeat === null ? <FieldDescription>Separe primero las celdas que se combinan con la fila de abajo</FieldDescription> : null}
        </FieldContent>
      </Field>
      {repeat ? (
        <div className="flex flex-wrap gap-4">
          <Field className="sm:max-w-60">
            <FieldLabel htmlFor={`${id}-name`}>Cada fila se llama</FieldLabel>
            <Input id={`${id}-name`} value={repeat.name ?? ""} placeholder={ROW_NAME} maxLength={ROW_NAME_LENGTH} disabled={disabled} autoComplete="off" data-grid-row-name onChange={(event) => change({ name: event.target.value })} />
            <FieldDescription>El botón dirá «Agregar {repeat.name?.trim() || ROW_NAME}»</FieldDescription>
          </Field>
          {([["min", "Mínimo", repeat.min], ["max", "Máximo", repeat.max]] as const).map(([setting, label, value]) => (
            <Field key={setting} className="w-24">
              <FieldLabel htmlFor={`${id}-${setting}`}>{label}</FieldLabel>
              <Input id={`${id}-${setting}`} inputMode="numeric" autoComplete="off" maxLength={3} value={value ?? ""} disabled={disabled} aria-invalid={wrong || undefined} onChange={(event) => change({ [setting]: countOf(event.target.value) })} />
            </Field>
          ))}
          {wrong ? <p className="w-full text-sm text-destructive-text" role="status">El mínimo no puede superar el máximo</p> : null}
        </div>
      ) : null}
    </div>
  )
}

export function TemplateGridCell({ answer, count, row, disabled, onText, onAnswer, onRepeat }: TemplateGridCellProps) {
  const id = useId()
  const type = answer ? typeOf(answer) : null
  const shown = answer ? "docente" : "texto"
  const choose = (value: string): void => {
    if (value === shown) return
    if (value === "texto") onText()
    else onAnswer((current) => current ?? asType(TYPES[0]!, null))
  }
  const change = (settings: Partial<ResponseAttrs>): void => onAnswer((current) => ({ ...(current ?? asType(TYPES[0]!, null)), ...settings }))

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-lg border bg-muted/40 p-4" data-grid-cell>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p id={`${id}-title`} className="text-sm font-medium">{count > 1 ? `${count} celdas elegidas` : "Celda elegida"}</p>
        <div className="inline-flex rounded-lg bg-muted p-1" role="radiogroup" aria-labelledby={`${id}-title`}>
          {CONTENTS.map((content) => (
            <button
              key={content.value}
              type="button"
              role="radio"
              aria-checked={shown === content.value}
              disabled={disabled}
              data-grid-content={content.value}
              className={cn("rounded-md px-3 py-1 text-sm font-medium transition-interactive", shown === content.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              onClick={() => choose(content.value)}
            >
              {content.label}
            </button>
          ))}
        </div>
      </div>

      {answer && type ? (
        <>
          <div className="flex flex-col gap-4 sm:flex-row">
            <Field className="sm:max-w-60">
              <FieldLabel htmlFor={`${id}-type`}>Tipo de respuesta</FieldLabel>
              <NativeSelect id={`${id}-type`} value={type.id} disabled={disabled} data-grid-type onChange={(event) => onAnswer((current) => asType(TYPES.find((item) => item.id === event.target.value)!, current))}>
                {TYPES.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>{item.label}</NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor={`${id}-help`}>Ayuda para el docente</FieldLabel>
              <Input id={`${id}-help`} value={answer.help ?? ""} maxLength={RESPONSE_HELP_LENGTH} disabled={disabled} autoComplete="off" data-grid-help onChange={(event) => change({ help: event.target.value })} />
            </Field>
          </div>
          {MARKERS[type.id] ? <TemplateFormOptions value={answer.options} marker={MARKERS[type.id]!} disabled={disabled} onValueChange={(options) => change({ options })} /> : null}
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <Field orientation="horizontal" className="w-fit">
              <Switch id={`${id}-required`} checked={responseRequired(answer)} disabled={disabled} data-grid-required onCheckedChange={(required) => change({ required })} />
              <FieldLabel htmlFor={`${id}-required`}>Obligatoria</FieldLabel>
            </Field>
            {answer.kind === NUMBER_KIND ? (
              <Field orientation="horizontal" className="w-fit">
                <Switch id={`${id}-decimals`} checked={answer.decimals === true} disabled={disabled} data-grid-decimals onCheckedChange={(decimals) => change({ decimals })} />
                <FieldContent>
                  <FieldLabel htmlFor={`${id}-decimals`}>Con decimales</FieldLabel>
                  <FieldDescription>Se escriben con coma, como 12,50</FieldDescription>
                </FieldContent>
              </Field>
            ) : null}
          </div>
        </>
      ) : null}

      {row ? <GridRow row={row} disabled={disabled} onRepeat={onRepeat} /> : null}
    </div>
  )
}
