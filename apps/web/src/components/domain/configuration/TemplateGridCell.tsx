"use client"

import { Settings2 } from "lucide-react"
import { useId, useRef, useState } from "react"
import { newRowKey, type CellAuto, type ChosenRow } from "@/components/domain/configuration/templateGrid"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { hasOptions, NEW_OPTION, questionTypeOf, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { FREE_TEXT_KIND, MARK_LABEL, NUMBER_KIND, RESPONSE_HELP_LENGTH, responseRequired, type ResponseAttrs, type ResponseOption } from "@silabos/shared/lib/responseKinds"
import { MARK_DISPLAY, MARK_OPTION, type Repeat } from "@silabos/shared/lib/responseTable"
import { useTemplateGoals } from "@/lib/templateGoals"

type TemplateGridCellProps = {
  answer: ResponseAttrs | null
  auto: CellAuto | null
  count: number
  row: ChosenRow | null
  hasBooks: boolean
  disabled: boolean
  place: { top: number; right: number }
  focused: boolean
  onReturn: () => void
  onText: () => void
  onAnswer: (attrsOf: (current: ResponseAttrs | null) => ResponseAttrs) => void
  onAuto: (auto: CellAuto) => void
  onRepeat: (repeat: Repeat | null) => void
  columnTitle: string
  goalTitle: string
  onGoalTitle: (title: string) => void
}

const MARK: QuestionType = { id: "marca", label: MARK_LABEL, group: 1, kind: "una", display: MARK_DISPLAY }
const TYPES = [...["corta", "parrafo", "lista", "desplegable", "casillas"].map((id) => QUESTION_TYPES.find((type) => type.id === id)!), MARK, ...["numero", "fecha"].map((id) => QUESTION_TYPES.find((type) => type.id === id)!)]
const MARKERS: Record<string, OptionMarker> = { desplegable: "radio", casillas: "check" }

const typeOf = (answer: ResponseAttrs): QuestionType => {
  if (answer.display === MARK_DISPLAY) return MARK
  const id = questionTypeOf(answer)?.id
  return TYPES.find((type) => type.id === (id === "opciones" ? "desplegable" : id)) ?? TYPES[0]!
}

const optionsFor = (type: QuestionType, current: ResponseAttrs | null): ResponseOption[] => {
  if (!hasOptions(type)) return []
  if (type === MARK) return [MARK_OPTION]
  return current?.options.length && current.display !== MARK_DISPLAY ? current.options : [NEW_OPTION]
}

const asType = (type: QuestionType, current: ResponseAttrs | null): ResponseAttrs => ({
  kind: type.kind!,
  options: optionsFor(type, current),
  value: null,
  required: current?.required,
  help: current?.help,
  ...(type.display ? { display: type.display } : {}),
  ...(type.kind === FREE_TEXT_KIND ? { singleLine: Boolean(type.singleLine), joinable: current?.joinable, ...(type.singleLine ? {} : { format: false }) } : {}),
})

const CONTENTS = [
  { value: "texto", label: "Texto fijo" },
  { value: "docente", label: "Lo llena el docente" },
] as const

const NO_GOAL = "ninguna"
const GOAL_LABEL_LENGTH = 60
const GOAL_TITLE_LENGTH = 120

function Choice({ id, value, options, disabled, onValueChange }: { id: string; value: string; options: Array<[string, string]>; disabled: boolean; onValueChange: (value: string) => void }) {
  return (
    <Select value={value} disabled={disabled} onValueChange={onValueChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map(([option, label]) => (
            <SelectItem key={option} value={option}>{label}</SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function GridRow({ row: { repeat, merged }, hasBooks, disabled, onRepeat }: { row: ChosenRow; hasBooks: boolean; disabled: boolean; onRepeat: (repeat: Repeat | null) => void }) {
  const id = useId()
  const blocked = merged && repeat === null

  return (
    <div className="flex flex-col gap-3 border-t pt-3" data-grid-row>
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

type CellOptionsProps = Omit<TemplateGridCellProps, "place" | "focused" | "onReturn">

function CellOptions({ answer, auto, count, row, hasBooks, disabled, onText, onAnswer, onAuto, onRepeat, columnTitle, goalTitle, onGoalTitle }: CellOptionsProps) {
  const id = useId()
  const goals = useTemplateGoals()
  const goalOptions: Array<[string, string]> = [[NO_GOAL, "Sin meta"], ...goals.map(({ key, label }): [string, string] => [key, label]), ...(auto?.goal && !goals.some(({ key }) => key === auto.goal) ? [[auto.goal, auto.goal] as [string, string]] : [])]
  const type = answer ? typeOf(answer) : null
  const shown = answer ? "docente" : "texto"
  const choose = (value: string): void => {
    if (value === shown) return
    if (value === "texto") onText()
    else onAnswer((current) => current ?? asType(TYPES[0]!, null))
  }
  const change = (settings: Partial<ResponseAttrs>): void => onAnswer((current) => ({ ...(current ?? asType(TYPES[0]!, null)), ...settings }))

  return (
    <>
      {count > 1 ? <p className="text-sm text-muted-foreground">{count} celdas elegidas</p> : null}
      <div className="flex rounded-lg bg-muted p-1" role="radiogroup" aria-label="Qué lleva la celda">
        {CONTENTS.map((content) => (
          <button
            key={content.value}
            type="button"
            role="radio"
            aria-checked={shown === content.value}
            disabled={disabled}
            data-grid-content={content.value}
            className={cn("flex-1 rounded-md px-2 py-1 text-sm font-medium whitespace-nowrap transition-interactive", shown === content.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            onClick={() => choose(content.value)}
          >
            {content.label}
          </button>
        ))}
      </div>

      {answer && type ? (
        <>
          <Field>
            <FieldLabel htmlFor={`${id}-type`}>Tipo de respuesta</FieldLabel>
            <Choice id={`${id}-type`} value={type.id} options={TYPES.map((item) => [item.id, item.label])} disabled={disabled} onValueChange={(value) => onAnswer((current) => asType(TYPES.find((item) => item.id === value)!, current))} />
          </Field>
          {MARKERS[type.id] ? <TemplateFormOptions value={answer.options} marker={MARKERS[type.id]!} disabled={disabled} onValueChange={(options) => change({ options })} /> : null}
          {type === MARK ? (
            <p className="text-sm text-muted-foreground">Póngalo en dos o más celdas seguidas: el docente marca solo una por fila</p>
          ) : null}
          <Field>
            <FieldLabel htmlFor={`${id}-help`}>Ayuda para el docente</FieldLabel>
            <Input id={`${id}-help`} value={answer.help ?? ""} maxLength={RESPONSE_HELP_LENGTH} disabled={disabled} autoComplete="off" data-grid-help onChange={(event) => change({ help: event.target.value })} />
          </Field>
          <Field orientation="horizontal" className="w-fit">
            <Switch id={`${id}-required`} checked={responseRequired(answer)} disabled={disabled} data-grid-required onCheckedChange={(required) => change({ required })} />
            <FieldLabel htmlFor={`${id}-required`}>Obligatoria</FieldLabel>
          </Field>
          {answer.kind === FREE_TEXT_KIND && row?.repeat ? (
            <Field orientation="horizontal" className="w-fit">
              <Switch id={`${id}-joinable`} checked={answer.joinable === true} disabled={disabled} data-grid-joinable onCheckedChange={(joinable) => change({ joinable })} />
              <FieldLabel htmlFor={`${id}-joinable`}>El docente puede unirla con la de arriba</FieldLabel>
            </Field>
          ) : null}
          {answer.kind === NUMBER_KIND ? (
            <Field orientation="horizontal" className="w-fit">
              <Switch id={`${id}-decimals`} checked={answer.decimals === true} disabled={disabled} data-grid-decimals onCheckedChange={(decimals) => change({ decimals })} />
              <FieldLabel htmlFor={`${id}-decimals`}>Con decimales</FieldLabel>
            </Field>
          ) : null}
        </>
      ) : null}

      {!answer && auto?.kind === "suma" ? (
        <Field>
          <FieldLabel htmlFor={`${id}-goal`}>Debe llegar a</FieldLabel>
          <Choice id={`${id}-goal`} value={auto.goal ?? NO_GOAL} options={goalOptions} disabled={disabled} onValueChange={(value) => onAuto({ ...auto, goal: value === NO_GOAL ? null : value })} />
          <FieldDescription>Doble clic en la fórmula para cambiarla</FieldDescription>
        </Field>
      ) : null}
      {!answer && auto?.kind === "suma" && auto.goal ? (
        <>
          <Field>
            <FieldLabel htmlFor={`${id}-goal-label`}>Nombre en la barra</FieldLabel>
            <Input id={`${id}-goal-label`} value={auto.label ?? ""} placeholder={columnTitle} maxLength={GOAL_LABEL_LENGTH} disabled={disabled} autoComplete="off" data-grid-goal-label onChange={(event) => onAuto({ ...auto, label: event.target.value === "" ? null : event.target.value })} />
            {columnTitle ? <FieldDescription>Si lo deja vacío, sale «{columnTitle}»</FieldDescription> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-goal-title`}>Título de la barra</FieldLabel>
            <Input id={`${id}-goal-title`} value={goalTitle} maxLength={GOAL_TITLE_LENGTH} disabled={disabled} autoComplete="off" data-grid-goal-title onChange={(event) => onGoalTitle(event.target.value)} />
            <FieldDescription>Es el mismo para todas las sumas de la tabla</FieldDescription>
          </Field>
        </>
      ) : null}
      {!answer && !auto ? <p className="text-sm text-muted-foreground" data-grid-formula-hint>Escriba = en la celda para sumar o numerar</p> : null}

      {row ? <GridRow row={row} hasBooks={hasBooks} disabled={disabled} onRepeat={onRepeat} /> : null}
    </>
  )
}

export function TemplateGridCell({ place, focused, onReturn, ...options }: TemplateGridCellProps) {
  const [open, setOpen] = useState(false)
  const escaped = useRef(false)
  if (!focused && !open) return null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="absolute z-10 -ml-1 h-6 -translate-x-full -translate-y-1/2 bg-popover px-2 text-xs shadow-surface"
          style={{ top: place.top, left: place.right }}
          data-grid-options
          onMouseDown={(event) => event.preventDefault()}
        >
          <Settings2 data-icon="inline-start" aria-hidden="true" />
          Opciones
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Opciones de la celda"
        className="flex max-h-(--radix-popover-content-available-height) w-80 flex-col gap-3 overflow-y-auto"
        data-grid-cell
        onEscapeKeyDown={() => {
          escaped.current = true
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (escaped.current) onReturn()
          escaped.current = false
        }}
      >
        <CellOptions {...options} />
      </PopoverContent>
    </Popover>
  )
}
