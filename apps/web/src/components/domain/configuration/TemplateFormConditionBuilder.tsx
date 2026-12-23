"use client"

import { Plus, X } from "lucide-react"
import { useState } from "react"
import { conditionSourceOf, conditionSourcesBefore, isDatumSource, testsOfSource } from "@/components/domain/configuration/templateConditionSources"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { conditionSourceKey, conditionOf, type ConditionSource } from "@/lib/responseConditions"
import { CONDITION_RULES_MAX, CONDITION_TEST_LABELS, runtimeRulesOf, takesOptions, takesValue, type ConditionTest } from "@silabos/shared/lib/conditions"

type Row = { source: string; test: ConditionTest | ""; options: string[]; value: string }

type TemplateFormConditionBuilderProps = { draft: TemplateDraft; sectionId: string; fieldId: string; disabled: boolean }

const EMPTY: Row = { source: "", test: "", options: [], value: "" }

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

export function TemplateFormConditionBuilder({ draft, sectionId, fieldId, disabled }: TemplateFormConditionBuilderProps) {
  const sources = conditionSourcesBefore(draft.sections, fieldId)
  const saved = draft.sections.flatMap((section) => section.fields).find((item) => item.id === fieldId)?.show_if
  const [rows, setRows] = useState<Row[]>(() => rowsOf(draft, fieldId, sources))
  const [union, setUnion] = useState<"y" | "o">(() => conditionOf(saved)?.union ?? "o")
  const [seen, setSeen] = useState(JSON.stringify(saved ?? null))
  const now = JSON.stringify(saved ?? null)
  if (seen !== now) {
    setSeen(now)
    if (saved) {
      setRows(rowsOf(draft, fieldId, sources))
      setUnion(conditionOf(saved)?.union ?? "o")
    }
  }

  const commit = (next: Row[], nextUnion: "y" | "o"): void => {
    setRows(next)
    setUnion(nextUnion)
    if (!next.every((row) => complete(row, sources))) return
    const rules = next.map((row) => ({ source: sources.find((item) => conditionSourceKey(item) === row.source)!, test: row.test as ConditionTest, ...(takesOptions(row.test as ConditionTest) ? { options: row.options } : {}), ...(takesValue(row.test as ConditionTest) ? { value: row.value.trim() } : {}) }))
    setSeen("pending")
    draft.setFieldRules(fieldId, nextUnion, rules)
  }
  const change = (index: number, patch: Partial<Row>): void => commit(rows.map((row, position) => (position === index ? { ...row, ...patch } : row)), union)
  const remove = (index: number): void => {
    const next = rows.filter((_, position) => position !== index)
    if (next.length === 0) {
      setRows([EMPTY])
      setSeen("pending")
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
                <Select value={row.source === "" ? undefined : row.source} disabled={disabled} onValueChange={(key) => change(index, { source: key, test: "", options: [], value: "" })}>
                  <SelectTrigger className="w-auto min-w-48 max-w-full" aria-label="Pregunta o dato" aria-invalid={row.source === "" || undefined} data-condition-source>
                    <SelectValue placeholder="Elija una pregunta o un dato" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map(({ title, items }) => (
                      <SelectGroup key={title}>
                        <SelectLabel>{title}</SelectLabel>
                        {items.map((item) => (
                          <SelectItem key={conditionSourceKey(item)} value={conditionSourceKey(item)}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                {source ? (
                  <Select value={row.test === "" ? undefined : row.test} disabled={disabled} onValueChange={(test) => change(index, { test: test as ConditionTest, options: [], value: "" })}>
                    <SelectTrigger className="w-auto" aria-label="Comparación" aria-invalid={row.test === "" || undefined} data-condition-test>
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
                    aria-invalid={incomplete || undefined}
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
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={disabled || rows.length >= CONDITION_RULES_MAX || !rows.every((row) => complete(row, sources))} data-condition-add onClick={() => setRows([...rows, EMPTY])}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar regla
      </Button>
    </div>
  )
}
