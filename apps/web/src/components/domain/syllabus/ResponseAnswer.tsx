"use client"

import { X } from "lucide-react"
import { useId, useState } from "react"
import { DatePicker } from "@/components/DatePicker"
import { ClearChoice } from "@/components/domain/ChoiceGroup"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { GuardedNumberInput } from "@/components/domain/GuardedNumberInput"
import { LinearScale } from "@/components/domain/syllabus/LinearScale"
import { useFieldOptionGroups } from "@/components/domain/syllabus/OptionBankContext"
import { TextOptionsField } from "@/components/domain/syllabus/OptionsButton"
import { ResponseEntries } from "@/components/domain/syllabus/ResponseEntries"
import { ResponseTable } from "@/components/domain/syllabus/ResponseTable"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { parseNumber } from "@silabos/shared/lib/blocks/scope"
import { MARK_DISPLAY, MARK_OPTION } from "@silabos/shared/lib/responseTable"
import { numberDigits, numberText } from "@silabos/shared/lib/blocks/types"
import {
  clippedText,
  DATE_KIND,
  decimalComma,
  FREE_TEXT_KIND,
  LIST_KIND,
  LIST_MAX_ENTRIES,
  NUMBER_KIND,
  SCALE_KIND,
  TABLE_KIND,
  TIME_KIND,
  numberRange,
  responseMany,
  responseNumberSchema,
  responseRequired,
  responseSchema,
  type ResponseAttrs,
} from "@silabos/shared/lib/responseKinds"
import { cn } from "@/lib/utils"

type ResponseAnswerProps = {
  attrs: ResponseAttrs
  label: string
  disabled?: boolean
  inCell?: boolean
  /** Alignment of the table cell holding the answer, set in the template form. */
  align?: unknown
  askFor?: string
  onValueChange: (value: unknown) => void
}

const IN_CELL = "rounded-none border-0 bg-transparent px-2 outline-none! not-aria-invalid:shadow-none!"
const ALIGN_CLASS: Record<string, string> = { left: "text-left", center: "text-center", right: "text-right", justify: "text-justify" }
const alignClass = (align: unknown, fallback = ""): string => (typeof align === "string" && ALIGN_CLASS[align]) || fallback

const isKey = (value: unknown): value is string => typeof value === "string" && value !== ""

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

const plural = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

const limitsOf = (attrs: ResponseAttrs): string => {
  if (attrs.kind === NUMBER_KIND) return capitalized(numberRange(attrs.minValue, attrs.maxValue).trim())
  if (!responseMany(attrs.kind)) return ""
  const min = attrs.minChoices
  const max = attrs.maxChoices
  if (min && max) return min === max ? `Elija ${plural(min)}` : `Elija de ${min} a ${max} opciones`
  if (min) return `Elija al menos ${plural(min)}`
  if (max) return `Elija como máximo ${plural(max)}`
  return ""
}

function NumberAnswer({ attrs, label, disabled, optional, inCell, align, onValueChange }: { attrs: ResponseAttrs; label: string; disabled: boolean; optional: boolean; inCell: boolean; align: unknown; onValueChange: (value: number | null) => void }) {
  const stored = typeof attrs.value === "number" ? attrs.value : null
  const written = stored === null ? "" : decimalComma(stored)
  const [typed, setTyped] = useState(written)
  const shown = (typed === "" ? null : parseNumber(typed)) === stored ? typed : written
  const schema = responseNumberSchema(attrs)
  const { digits, decimals } = numberDigits(schema)

  return (
    <div className="min-w-0" data-response-number>
      <GuardedNumberInput
        schema={schema}
        inputMode={decimals > 0 ? "decimal" : "numeric"}
        className={inCell ? cn("w-full", alignClass(align, "text-center"), IN_CELL) : "w-48"}
        placeholder={inCell ? attrs.help : undefined}
        aria-label={label}
        aria-required={!optional}
        maxLength={digits + (decimals > 0 ? decimals + 1 : 0)}
        value={shown}
        disabled={disabled}
        onChange={(event) => {
          const next = numberText(event.target.value, schema).replace(".", ",")
          setTyped(next)
          onValueChange(next === "" ? null : parseNumber(next))
        }}
      />
    </div>
  )
}

export function ResponseAnswer({ attrs, label, disabled = false, inCell = false, align, askFor = "al coordinador", onValueChange }: ResponseAnswerProps) {
  const listId = useId()
  const schema = responseSchema(attrs.kind, attrs.options, attrs)
  const many = responseMany(attrs.kind)
  const optional = !responseRequired(attrs)
  const limits = limitsOf(attrs)
  const dateId = useId()
  const bankGroups = useFieldOptionGroups()
  const text = attrs.kind === FREE_TEXT_KIND && schema?.type === "string" && !("oneOf" in schema && schema.oneOf) ? schema : null
  const oneLine = text !== null && attrs.singleLine === true
  const written = typeof attrs.value === "string" ? attrs.value : ""
  const maxLength = text?.maxLength
  const chosen = Array.isArray(attrs.value) ? attrs.value.filter(isKey) : isKey(attrs.value) ? [attrs.value] : []
  const full = Boolean(attrs.maxChoices) && chosen.length >= attrs.maxChoices!

  const choose = (value: unknown): void => {
    if (!disabled) onValueChange(isKey(value) ? value : null)
  }
  const toggle = (key: string): void => {
    if (!disabled) onValueChange(attrs.options.map((option) => option.const).filter((item) => (item === key ? !chosen.includes(key) : chosen.includes(item))))
  }
  const typed = inCell && (text !== null || attrs.kind === NUMBER_KIND)
  const help = typed ? "" : [attrs.help, limits, optional && !text && !inCell ? "Opcional" : ""].filter(Boolean).join(" · ")
  const placeholder = inCell ? attrs.help : optional ? "Escriba aquí (opcional)" : "Escriba aquí"

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", (text || typed || attrs.kind === LIST_KIND || attrs.kind === TABLE_KIND) && "w-full")}>
      {attrs.kind === DATE_KIND ? (
        <div className={inCell ? "w-full min-w-32" : "w-fit min-w-48"} role="group" aria-label={label} data-response-date>
          <DatePicker id={dateId} value={written} required={!optional} disabled={disabled} onValueChange={(next) => onValueChange(next)} />
        </div>
      ) : attrs.kind === TIME_KIND ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2" data-response-time>
          <Input
            type="time"
            className="w-32"
            aria-label={label}
            aria-required={!optional}
            value={written}
            disabled={disabled}
            onChange={(event) => onValueChange(event.target.value)}
          />
          {optional && written ? (
            <IconTooltip label={`Quitar hora de ${label}`}>
              <Button type="button" variant="outline" size="icon-sm" className="w-fit" aria-label={`Quitar hora de ${label}`} disabled={disabled} onClick={() => onValueChange("")}>
                <X aria-hidden="true" />
              </Button>
            </IconTooltip>
          ) : null}
        </div>
      ) : attrs.kind === SCALE_KIND ? (
        <LinearScale attrs={attrs} label={label} disabled={disabled} onValueChange={onValueChange} />
      ) : attrs.kind === LIST_KIND ? (
        <ResponseEntries value={attrs.value} label={label} max={attrs.maxEntries ?? LIST_MAX_ENTRIES} disabled={disabled} onValueChange={onValueChange} />
      ) : attrs.kind === TABLE_KIND ? (
        attrs.table ? <ResponseTable table={attrs.table} value={attrs.value} label={label} required={!optional} disabled={disabled} askFor={askFor} onValueChange={onValueChange} /> : null
      ) : attrs.kind === NUMBER_KIND ? (
        <NumberAnswer attrs={attrs} label={label} disabled={disabled} optional={optional} inCell={inCell} align={align} onValueChange={onValueChange} />
      ) : oneLine && !inCell ? (
        <TextOptionsField groups={disabled ? [] : bankGroups} className="w-full" onValueChange={(next) => onValueChange(maxLength === undefined ? next : clippedText(next, maxLength))}>
          <Input
            className="w-full"
            placeholder={placeholder}
            aria-label={label}
            maxLength={maxLength}
            value={written}
            disabled={disabled}
            onChange={(event) => onValueChange(event.target.value)}
          />
        </TextOptionsField>
      ) : text ? (
        <Textarea
          className={cn("min-h-9 w-full", inCell && cn(IN_CELL, alignClass(align)))}
          placeholder={placeholder}
          aria-label={label}
          maxLength={maxLength}
          value={written}
          disabled={disabled}
          onChange={(event) => onValueChange(oneLine ? event.target.value.replace(/\s*[\r\n]+\s*/g, " ") : event.target.value)}
        />
      ) : attrs.display === MARK_DISPLAY ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={chosen.length > 0}
          aria-label={label}
          disabled={disabled}
          className="absolute inset-0 text-center text-base font-semibold outline-none disabled:cursor-not-allowed"
          onClick={() => onValueChange(chosen.length > 0 ? null : MARK_OPTION.const)}
        >
          {chosen.length > 0 ? MARK_OPTION.title : null}
        </button>
      ) : attrs.options.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin opciones disponibles: solicítelas {askFor}</p>
      ) : !many ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2" data-response-dropdown>
          <Select value={chosen[0] ?? ""} disabled={disabled} onValueChange={choose}>
            <SelectTrigger className={inCell ? "w-full min-w-28" : "w-fit min-w-40"} aria-label={`Elegir en ${label}`}>
              <SelectValue placeholder={optional ? "Elegir (opcional)" : "Elegir"} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {attrs.options.map((option) => (
                  <SelectItem key={option.const} value={option.const}>
                    {option.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {optional && chosen.length ? <ClearChoice label={label} disabled={disabled} onClear={() => onValueChange(null)} /> : null}
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={label} data-response-many>
          {attrs.options.map((option) => {
            const checked = chosen.includes(option.const)
            return (
              <div key={option.const} className="flex min-w-0 items-center gap-2 text-base">
                <Checkbox id={`${listId}-${option.const}`} checked={checked} disabled={disabled || (full && !checked)} onCheckedChange={() => toggle(option.const)} />
                <label htmlFor={`${listId}-${option.const}`} className="min-w-0 break-words">{option.title}</label>
              </div>
            )
          })}
        </div>
      )}
      {help ? (
        <p className="text-sm text-muted-foreground" data-response-help>
          {help}
        </p>
      ) : null}
    </div>
  )
}
