"use client"

import { Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { useWatch } from "react-hook-form"
import { TemplateLayoutCellTools, type GridPosition } from "@/components/domain/configuration/TemplateLayoutCellTools"
import { TemplateLayoutGrid, type CellSelection } from "@/components/domain/configuration/TemplateLayoutGrid"
import type { TableDesign } from "@/components/domain/configuration/TemplateTableDesigner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { errorMap, serverMessage } from "@/lib/forms"
import { dropUnusedQuestions, fixedLayoutTable, fixedTableRows, placeCells, questionScope, rowsOf, type Choice, type LayoutTable, type StyleCatalog } from "@/lib/templateLayout"
import type { FixedQuestion, FixedTable } from "@silabos/shared/schemas/template"

type Selected = { table: number; cell: CellSelection }
type Condition = NonNullable<FixedTable["when"]>

const NO_STYLES: StyleCatalog = { colores: {}, estilos: {} }
const ALWAYS = ""
const TESTS = [
  { value: "zero:false", label: "no es cero" },
  { value: "zero:true", label: "es cero" },
  { value: "empty:false", label: "tiene un valor" },
  { value: "empty:true", label: "está vacío" },
]
const CELL_ERROR = /^tables\.(\d+)\.rows\.(\d+)\.cells\.(\d+)(\..+)?$/

export const newFixedTable = (): FixedTable => ({
  when: null,
  rows: [{ cells: [{ text: "", header: true }, { text: "", header: true }] }, { cells: [{ text: "" }, { text: "" }] }],
})

const testOf = (when: Condition): string => (when.empty !== undefined ? `empty:${String(when.empty)}` : `zero:${String(when.zero ?? false)}`)
const withTest = (variable: string, test: string): Condition => {
  const [name, value] = test.split(":")
  return name === "empty" ? { variable, empty: value === "true" } : { variable, zero: value === "true" }
}

export function FixedTableFields({ id, table, variables }: { id: string; table: TableDesign; variables: Choice[] }) {
  const { form } = table
  const tables = (useWatch({ control: form.control, name: "tables" }) ?? []) as FixedTable[]
  const questions = (useWatch({ control: form.control, name: "questions" }) ?? []) as FixedQuestion[]
  const scope = questionScope(questions)
  const [selected, setSelected] = useState<Selected | null>(null)
  const errors = errorMap(form.formState.errors)
  const general = serverMessage(form.formState.errors) ?? null
  const disabled = table.busy

  const setQuestions = (next: FixedQuestion[]): void => form.setValue("questions", next, { shouldDirty: true })
  const setTables = (next: FixedTable[]): void => {
    const kept = dropUnusedQuestions(form.getValues("questions") ?? [], tables, next)
    if (kept.length !== (form.getValues("questions") ?? []).length) setQuestions(kept)
    form.setValue("tables", next, { shouldDirty: true })
  }
  const changeTable = (index: number, change: Partial<FixedTable>): void => setTables(tables.map((item, at) => (at === index ? { ...item, ...change } : item)))
  const changeLayout = (index: number, layout: LayoutTable, position: GridPosition): void => {
    changeTable(index, { rows: fixedTableRows(layout) })
    const placed = placeCells(rowsOf(layout)).at(position.row, position.col)
    if (placed) setSelected({ table: index, cell: { row: placed.row, index: placed.index } })
  }
  const setCondition = (index: number, variable: string): void => {
    const current = tables[index]?.when
    changeTable(index, { when: variable === ALWAYS ? null : withTest(variable, current ? testOf(current) : TESTS[0]!.value) })
  }
  const removeTable = (index: number): void => {
    setSelected(null)
    setTables(tables.filter((_, at) => at !== index))
  }
  const cellErrors = (index: number): Record<string, string[]> => {
    const found: Record<string, string[]> = {}
    for (const [path, messages] of Object.entries(errors)) {
      const match = CELL_ERROR.exec(path)
      if (match && Number(match[1]) === index) (found[`${match[2]}.${match[3]}`] ??= []).push(...messages)
    }
    return found
  }
  const tableErrors = (index: number): string[] =>
    Object.entries(errors)
      .filter(([path]) => path.startsWith(`tables.${index}.`) && !CELL_ERROR.test(path))
      .flatMap(([, messages]) => messages)

  return (
    <>
      {general ? (
        <Alert variant="destructive" role="alert" data-table-designer-error>
          <AlertDescription>{general}</AlertDescription>
        </Alert>
      ) : null}
      <FieldError errors={errors.tables} />

      {tables.map((fixed, index) => {
        const layout = fixedLayoutTable(fixed.rows)
        const chosen = selected?.table === index ? selected.cell : null
        const invalid = cellErrors(index)
        const problems = tableErrors(index)
        const conditionId = `${id}-condition-${index}`
        return (
          <section key={index} className="flex min-w-0 flex-col gap-3" aria-label={`Tabla ${index + 1}`} data-fixed-table={index}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{tables.length > 1 ? `Tabla ${index + 1}` : ""}</h3>
              {tables.length > 1 ? (
                <Button type="button" variant="ghost" size="sm" disabled={disabled} data-fixed-remove onClick={() => removeTable(index)}>
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                  Quitar tabla
                </Button>
              ) : null}
            </div>
            {problems.length ? <FieldError errors={problems} data-fixed-errors /> : null}
            <TemplateLayoutGrid
              table={layout}
              scope={scope}
              catalog={NO_STYLES}
              variables={variables}
              selected={chosen}
              invalid={invalid}
              invalidRows={{}}
              onSelect={(cell) => setSelected({ table: index, cell })}
              onEdit={() => {}}
              web
            />
            {chosen ? (
              <div data-cell-panel className="min-[1500px]:fixed min-[1500px]:top-16 min-[1500px]:right-4 min-[1500px]:z-20 min-[1500px]:w-80">
                <div className="rounded-lg border bg-card p-3 shadow-sm min-[1500px]:max-h-[calc(100dvh-5rem)] min-[1500px]:overflow-y-auto">
                  <TemplateLayoutCellTools
                    fixed
                    table={layout}
                    selected={chosen}
                    scope={scope}
                    catalog={NO_STYLES}
                    variables={variables}
                    disabled={disabled}
                    cellErrors={invalid[`${chosen.row}.${chosen.index}`] ?? []}
                    rowErrors={[]}
                    onChange={(next, position) => changeLayout(index, next, position)}
                    onCode={() => {}}
                    onBack={() => setSelected(null)}
                    questions={questions}
                    questionErrors={errors}
                    onQuestions={setQuestions}
                  />
                  <div className="mt-4 flex flex-col gap-3 border-t pt-4" data-table-options>
                    <p className="text-sm font-medium">Tabla</p>
                    <Field data-invalid={errors.label ? true : undefined}>
                      <FieldLabel htmlFor={`${id}-label`}>Título de la tabla</FieldLabel>
                      <Input id={`${id}-label`} {...form.register("label")} maxLength={120} data-table-label />
                      <FieldError errors={errors.label} />
                    </Field>
                  <div className="flex flex-col gap-3">
                    <Field >
                      <FieldLabel htmlFor={conditionId}>Mostrar solo si</FieldLabel>
                      <NativeSelect id={conditionId} value={fixed.when?.variable ?? ALWAYS} disabled={disabled} data-fixed-condition onChange={(event) => setCondition(index, event.target.value)}>
                        <NativeSelectOption value={ALWAYS}>Siempre se muestra</NativeSelectOption>
                        {fixed.when && !variables.some((item) => item.value === fixed.when!.variable) ? <NativeSelectOption value={fixed.when.variable}>{fixed.when.variable}</NativeSelectOption> : null}
                        {variables.map((item) => <NativeSelectOption key={item.value} value={item.value}>{item.label}</NativeSelectOption>)}
                      </NativeSelect>
                    </Field>
                    {fixed.when ? (
                      <Field >
                        <FieldLabel htmlFor={`${conditionId}-test`}>El dato del sistema</FieldLabel>
                        <NativeSelect id={`${conditionId}-test`} value={testOf(fixed.when)} disabled={disabled} data-fixed-test onChange={(event) => changeTable(index, { when: withTest(fixed.when!.variable, event.target.value) })}>
                          {TESTS.map((test) => <NativeSelectOption key={test.value} value={test.value}>{test.label}</NativeSelectOption>)}
                        </NativeSelect>
                      </Field>
                    ) : null}
                  </div>
                    <div>
                      <Button type="button" variant="outline" size="sm" disabled={disabled} data-fixed-add onClick={() => setTables([...tables, newFixedTable()])}>
                        <Plus data-icon="inline-start" aria-hidden="true" />
                        Agregar otra tabla
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        )
      })}

    </>
  )
}
