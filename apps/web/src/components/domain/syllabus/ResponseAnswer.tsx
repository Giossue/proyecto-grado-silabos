"use client"

import { X } from "lucide-react"
import { useId, useState } from "react"
import { DatePicker } from "@/components/DatePicker"
import { ChoiceGroup, ClearChoice } from "@/components/domain/ChoiceGroup"
import { GuardedNumberInput } from "@/components/domain/syllabus/BlockForm"
import { LinearScale } from "@/components/domain/syllabus/LinearScale"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { parseNumber } from "@silabos/shared/lib/blocks/scope"
import { numberDigits, numberText } from "@silabos/shared/lib/blocks/types"
import {
  DATE_KIND,
  FREE_TEXT_KIND,
  NUMBER_KIND,
  RESPONSE_NUMBER_SCHEMA,
  SCALE_KIND,
  TIME_KIND,
  responseMany,
  responseRequired,
  responseSchema,
  responseSetting,
  type ResponseAttrs,
} from "@silabos/shared/lib/responseKinds"
import { cn } from "@/lib/utils"

type ResponseAnswerProps = {
  attrs: ResponseAttrs
  label: string
  disabled?: boolean
  askFor?: string
  onValueChange: (value: unknown) => void
}

const isKey = (value: unknown): value is string => typeof value === "string" && value !== ""

const plural = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

const limitsOf = (attrs: ResponseAttrs): string => {
  if (!responseMany(attrs.kind)) return ""
  const min = attrs.minChoices
  const max = attrs.maxChoices
  if (min && max) return min === max ? `Elija ${plural(min)}` : `Elija de ${min} a ${max} opciones`
  if (min) return `Elija al menos ${plural(min)}`
  if (max) return `Elija como máximo ${plural(max)}`
  return ""
}

const { digits: NUMBER_DIGITS, decimals: NUMBER_DECIMALS } = numberDigits(RESPONSE_NUMBER_SCHEMA)
const NUMBER_LENGTH = NUMBER_DIGITS + (NUMBER_DECIMALS > 0 ? NUMBER_DECIMALS + 1 : 0)

function NumberAnswer({ attrs, label, disabled, optional, onValueChange }: { attrs: ResponseAttrs; label: string; disabled: boolean; optional: boolean; onValueChange: (value: number | null) => void }) {
  const stored = typeof attrs.value === "number" ? attrs.value : null
  const [typed, setTyped] = useState(stored === null ? "" : String(stored))
  const shown = (typed === "" ? null : parseNumber(typed)) === stored ? typed : stored === null ? "" : String(stored)
  const hours = responseSetting(attrs, "numberFormat") === "horas"

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" data-response-number>
      <GuardedNumberInput
        schema={RESPONSE_NUMBER_SCHEMA}
        className="w-32"
        aria-label={label}
        aria-required={!optional}
        maxLength={NUMBER_LENGTH}
        value={shown}
        disabled={disabled}
        onChange={(event) => {
          const next = numberText(event.target.value, RESPONSE_NUMBER_SCHEMA)
          setTyped(next)
          onValueChange(next === "" ? null : parseNumber(next))
        }}
      />
      {hours ? <span className="text-sm text-muted-foreground">horas</span> : null}
    </div>
  )
}

export function ResponseAnswer({ attrs, label, disabled = false, askFor = "al coordinador", onValueChange }: ResponseAnswerProps) {
  const listId = useId()
  const schema = responseSchema(attrs.kind, attrs.options, attrs)
  const many = responseMany(attrs.kind)
  const dropdown = !many && responseSetting(attrs, "display") === "desplegable"
  const optional = !responseRequired(attrs)
  const limits = limitsOf(attrs)
  const dateId = useId()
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
  const help = [attrs.help, limits, optional && !text ? "Opcional" : ""].filter(Boolean).join(" · ")

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", text && "w-full")}>
      {attrs.kind === DATE_KIND ? (
        <div className="w-fit min-w-48" role="group" aria-label={label} data-response-date>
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
            <Button type="button" variant="ghost" size="sm" className="w-fit" aria-label={`Quitar hora de ${label}`} disabled={disabled} onClick={() => onValueChange("")}>
              <X data-icon="inline-start" aria-hidden="true" />
              Quitar hora
            </Button>
          ) : null}
        </div>
      ) : attrs.kind === SCALE_KIND ? (
        <LinearScale attrs={attrs} label={label} disabled={disabled} onValueChange={onValueChange} />
      ) : attrs.kind === NUMBER_KIND ? (
        <NumberAnswer attrs={attrs} label={label} disabled={disabled} optional={optional} onValueChange={onValueChange} />
      ) : oneLine ? (
        <Input
          className="w-full bg-background"
          placeholder={optional ? "Escriba aquí (opcional)" : "Escriba aquí"}
          aria-label={label}
          maxLength={maxLength}
          value={written}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
        />
      ) : text ? (
        <Textarea
          className="min-h-9 w-full bg-background"
          placeholder={optional ? "Escriba aquí (opcional)" : "Escriba aquí"}
          aria-label={label}
          maxLength={maxLength}
          value={written}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
        />
      ) : dropdown ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2" data-response-dropdown>
          <Select value={chosen[0] ?? ""} disabled={disabled || attrs.options.length === 0} onValueChange={choose}>
            <SelectTrigger className="w-fit min-w-40" aria-label={`Elegir en ${label}`}>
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
      ) : !many && attrs.options.length ? (
        <ChoiceGroup
          value={chosen[0]}
          label={label}
          disabled={disabled}
          removable={optional}
          options={attrs.options.map((option) => ({ value: option.const, label: option.title }))}
          onValueChange={choose}
        />
      ) : attrs.options.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay opciones para elegir: pídalas {askFor}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={label} data-response-many>
          {attrs.options.map((option) => {
            const checked = chosen.includes(option.const)
            return (
              <div key={option.const} className="flex min-w-0 items-center gap-2 text-sm">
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
