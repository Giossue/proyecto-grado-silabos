"use client"

import { useId } from "react"
import { newRowKey, type CellAuto, type ChosenRow } from "@/components/domain/configuration/templateGrid"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { hasOptions, NEW_OPTION, questionTypeOf, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { FREE_TEXT_KIND, NUMBER_KIND, RESPONSE_HELP_LENGTH, responseRequired, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { AUTO_KINDS, SUM_GOALS, type AutoKind, type Repeat } from "@silabos/shared/lib/responseTable"

type TemplateGridCellProps = {
  answer: ResponseAttrs | null
  auto: CellAuto | null
  count: number
  row: ChosenRow | null
  hasBooks: boolean
  disabled: boolean
  onText: () => void
  onAnswer: (attrsOf: (current: ResponseAttrs | null) => ResponseAttrs) => void
  onAuto: (auto: CellAuto) => void
  onRepeat: (repeat: Repeat | null) => void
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
  { value: "solo", label: "Se llena solo" },
] as const

function GridRow({ row: { repeat, merged }, hasBooks, disabled, onRepeat }: { row: ChosenRow; hasBooks: boolean; disabled: boolean; onRepeat: (repeat: Repeat | null) => void }) {
  const id = useId()
  const blocked = merged && repeat === null

  return (
    <div className="flex flex-col gap-3 border-t pt-4" data-grid-row>
      <Field orientation="horizontal" className="w-fit">
        <Switch id={id} checked={repeat !== null} disabled={disabled || blocked} data-grid-repeat onCheckedChange={(on) => onRepeat(on ? { id: newRowKey() } : null)} />
        <FieldContent>
          <FieldLabel htmlFor={id}>El docente puede agregar más filas como esta</FieldLabel>
          {blocked ? <FieldDescription>Separe primero las celdas que se combinan con la fila de abajo</FieldDescription> : null}
        </FieldContent>
      </Field>
      {repeat ? (
        <Field orientation="horizontal" className="w-fit">
          <Switch id={`${id}-library`} checked={repeat.library === true} disabled={disabled || (!hasBooks && repeat.library !== true)} data-grid-library onCheckedChange={(on) => onRepeat(on ? { id: repeat.id, library: true } : { id: repeat.id })} />
          <FieldContent>
            <FieldLabel htmlFor={`${id}-library`}>Se puede buscar en la biblioteca</FieldLabel>
            {hasBooks ? null : <FieldDescription>Para libros: ponga columnas como Autor, Título, Año o ISBN</FieldDescription>}
          </FieldContent>
        </Field>
      ) : null}
    </div>
  )
}

function GridAuto({ auto: { kind, goal }, disabled, onAuto }: { auto: CellAuto; disabled: boolean; onAuto: (auto: CellAuto) => void }) {
  const id = useId()

  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <Field className="sm:max-w-60">
        <FieldLabel htmlFor={`${id}-kind`}>Qué pone</FieldLabel>
        <NativeSelect id={`${id}-kind`} value={kind} disabled={disabled} data-grid-auto onChange={(event) => onAuto({ kind: event.target.value as AutoKind, goal: null })}>
          {Object.entries(AUTO_KINDS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {kind === "suma" ? (
        <Field className="sm:max-w-80">
          <FieldLabel htmlFor={`${id}-goal`}>Debe llegar a</FieldLabel>
          <NativeSelect id={`${id}-goal`} value={goal ?? ""} disabled={disabled} data-grid-goal onChange={(event) => onAuto({ kind, goal: event.target.value || null })}>
            <NativeSelectOption value="">Sin meta</NativeSelectOption>
            {Object.entries(SUM_GOALS).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      ) : null}
    </div>
  )
}

export function TemplateGridCell({ answer, auto, count, row, hasBooks, disabled, onText, onAnswer, onAuto, onRepeat }: TemplateGridCellProps) {
  const id = useId()
  const type = answer ? typeOf(answer) : null
  const shown = answer ? "docente" : auto ? "solo" : "texto"
  const choose = (value: string): void => {
    if (value === shown) return
    if (value === "texto") onText()
    else if (value === "solo") onAuto({ kind: "suma", goal: null })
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

      {!answer && auto ? <GridAuto auto={auto} disabled={disabled} onAuto={onAuto} /> : null}

      {row ? <GridRow row={row} hasBooks={hasBooks} disabled={disabled} onRepeat={onRepeat} /> : null}
    </div>
  )
}
