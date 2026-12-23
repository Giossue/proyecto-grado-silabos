"use client"

import { Plus, X } from "lucide-react"
import { useEffect, useEffectEvent, useState } from "react"
import { TemplateConditionSourceSelect } from "@/components/domain/configuration/TemplateConditionSourceSelect"
import { conditionSourceOf, conditionSourcesBefore, isDatumSource, testsOfSource } from "@/components/domain/configuration/templateConditionSources"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { conditionSourceKey, conditionOf, type ConditionSource } from "@/lib/responseConditions"
import { CONDITION_RULES_MAX, CONDITION_TEST_LABELS, runtimeRulesOf, takesOptions, takesValue, type ConditionTest } from "@silabos/shared/lib/conditions"

type Row = { source: string; test: ConditionTest | ""; options: string[]; value: string }

type TemplateFormConditionBuilderProps = {
  draft: TemplateDraft
  sectionId: string
  fieldId: string
  disabled: boolean
  /** Someone tried to save with a rule half written: only then what is missing is marked. */
  asked?: boolean
  onUnfinished?: (fieldId: string, unfinished: boolean) => void
}

const EMPTY: Row = { source: "", test: "", options: [], value: "" }
const OWN_CHANGE = "pending"

const isBlank = (row: Row): boolean => row.source === "" && row.test === ""

const rowsOf = (draft: TemplateDraft, fieldId: string, sources: ConditionSource[]): Row[] => {
  const field = draft.sections.flatMap((section) => section.fields).find((item) => item.id === fieldId)
  const condition = conditionOf(field?.show_if)
  if (!condition) return [EMPTY]
  return runtimeRulesOf(condition).map((rule) => {
    const source = conditionSourceOf({ response: rule.response, options: [] }, sources)
    return { source: source ? conditionSourceKey(source) : "", test: rule.test, options: rule.options ?? [], value: rule.value ?? "" }
  })
}

const complete = (row: Row, sources: ConditionSource[]): boolean => {
  const source = sources.find((item) => conditionSourceKey(item) === row.source)
  if (!source || row.test === "" || !testsOfSource(source).includes(row.test)) return false
  if (takesOptions(row.test)) return row.options.length > 0
  if (!takesValue(row.test)) return true
  const value = row.value.trim()
  return value !== "" && (source.kind !== "numero" || !Number.isNaN(Number(value.replace(",", "."))))
}

export function TemplateFormConditionBuilder({ draft, sectionId, fieldId, disabled, asked = false, onUnfinished }: TemplateFormConditionBuilderProps) {
  const sources = conditionSourcesBefore(draft.sections, fieldId)
  const saved = draft.sections.flatMap((section) => section.fields).find((item) => item.id === fieldId)?.show_if
  const [rows, setRows] = useState<Row[]>(() => rowsOf(draft, fieldId, sources))
  const [union, setUnion] = useState<"y" | "o">(() => conditionOf(saved)?.union ?? "o")
  const [seen, setSeen] = useState(JSON.stringify(saved ?? null))
  const now = JSON.stringify(saved ?? null)
  if (seen !== now) {
    setSeen(now)
    if (saved && seen !== OWN_CHANGE) {
      setRows(rowsOf(draft, fieldId, sources))
      setUnion(conditionOf(saved)?.union ?? "o")
    }
  }

  const unfinished = rows.some((row) => row.source !== "" && !complete(row, sources))
  const report = useEffectEvent((value: boolean): void => onUnfinished?.(fieldId, value))
  useEffect(() => {
    report(unfinished)
    return () => report(false)
  }, [unfinished])

  const commit = (next: Row[], nextUnion: "y" | "o"): void => {
    setRows(next)
    setUnion(nextUnion)
    const written = next.filter((row) => !isBlank(row))
    if (written.length === 0 || !written.every((row) => complete(row, sources))) return
    const rules = written.map((row) => ({ source: sources.find((item) => conditionSourceKey(item) === row.source)!, test: row.test as ConditionTest, ...(takesOptions(row.test as ConditionTest) ? { options: row.options } : {}), ...(takesValue(row.test as ConditionTest) ? { value: row.value.trim() } : {}) }))
    setSeen(OWN_CHANGE)
    draft.setFieldRules(fieldId, nextUnion, rules)
  }
  const change = (index: number, patch: Partial<Row>): void => commit(rows.map((row, position) => (position === index ? { ...row, ...patch } : row)), union)
  const remove = (index: number): void => {
    const next = rows.filter((_, position) => position !== index)
    if (next.every(isBlank)) {
      setRows([EMPTY])
      setSeen(OWN_CHANGE)
      draft.setFieldRules(fieldId, "o", [])
      return
    }
    commit(next, union)
  }

  const groups = [
    { title: "Preguntas", items: sources.filter((source) => !isDatumSource(source)) },
    { title: "Datos del sistema", items: sources.filter(isDatumSource) },
  ].filter(({ items }) => items.length > 0)

  if (sources.length === 0) {
    return <p className="text-sm text-muted-foreground" data-condition-empty>Antes de esta pregunta no hay otra con la que se pueda comparar</p>
  }

  return (
    <div className="flex min-w-0 flex-col gap-3" role="group" aria-label="Mostrar solo si" data-condition-builder data-condition-section={sectionId}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Mostrar esta pregunta solo si</span>
        {rows.length > 1 ? (
          <Select value={union} disabled={disabled} onValueChange={(value) => commit(rows, value === "y" ? "y" : "o")}>
            <SelectTrigger className="w-auto" aria-label="Cuántas reglas deben cumplirse" data-condition-union>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="y">se cumplen todas</SelectItem>
                <SelectItem value="o">se cumple alguna</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : null}
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const source = sources.find((item) => conditionSourceKey(item) === row.source)
          const tests = source ? testsOfSource(source) : []
          const incomplete = !complete(row, sources)
          return (
            <li key={index} className="flex min-w-0 flex-col gap-2" data-condition-rule={index}>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <TemplateConditionSourceSelect groups={groups} value={row.source} disabled={disabled} invalid={row.source === "" && !isBlank(row)} onValueChange={(key) => change(index, { source: key, test: "", options: [], value: "" })} />
                {source ? (
                  <Select value={row.test} disabled={disabled} onValueChange={(test) => change(index, { test: test as ConditionTest, options: [], value: "" })}>
                    <SelectTrigger className="w-auto" aria-label="Comparación" aria-invalid={(asked && row.test === "") || undefined} data-condition-test>
                      <SelectValue placeholder="Elija cómo comparar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {tests.map((test) => (
                          <SelectItem key={test} value={test}>
                            {CONDITION_TEST_LABELS[test]}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                ) : null}
                {row.test !== "" && takesValue(row.test) ? (
                  <Input
                    value={row.value}
                    disabled={disabled}
                    aria-label="Valor"
                    aria-invalid={(incomplete && (asked || row.value.trim() !== "")) || undefined}
                    inputMode={source?.kind === "numero" ? "decimal" : undefined}
                    autoComplete="off"
                    className="w-40"
                    data-condition-value
                    onChange={(event) => change(index, { value: event.target.value })}
                  />
                ) : null}
                <Button type="button" variant="outline" size="icon-sm" aria-label="Quitar la regla" disabled={disabled} data-condition-remove-rule onClick={() => remove(index)}>
                  <X aria-hidden="true" />
                </Button>
              </div>
              {source && row.test !== "" && takesOptions(row.test) ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 pl-1" role="group" aria-label="Opciones" data-condition-options>
                  {source.options.map((option) => (
                    <label key={option.const} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={row.options.includes(option.const)}
                        disabled={disabled}
                        onCheckedChange={(on) => change(index, { options: on ? [...row.options, option.const] : row.options.filter((item) => item !== option.const) })}
                      />
                      {option.title}
                    </label>
                  ))}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      {asked && unfinished ? <p className="text-sm text-destructive-text" role="status" data-condition-unfinished>Complete la regla o quítela</p> : null}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={disabled || rows.length >= CONDITION_RULES_MAX || !rows.every((row) => complete(row, sources))} data-condition-add onClick={() => setRows([...rows, EMPTY])}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar regla
      </Button>
    </div>
  )
}
