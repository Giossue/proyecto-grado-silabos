"use client"

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react"
import { useState, type CSSProperties, type FormEvent } from "react"
import { Controller, useFieldArray, useWatch } from "react-hook-form"
import { ApiError } from "@/api/client"
import { designRepeatableTable, type DesignedTable, type RepeatableTableCellType, type RepeatableTableColumn, type RepeatableTableDesign } from "@/api/template"
import { uniqueKey } from "@/components/domain/configuration/templateStructure"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { ResponseOptionsEditor } from "@/components/domain/syllabus/ResponseOptionsEditor"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { applyApiErrors, errorMap, serverMessage, useSchemaForm } from "@/lib/forms"
import type { ResponseOption } from "@silabos/shared/lib/responseKinds"
import { FixedTableFields, newFixedTable } from "@/components/domain/configuration/TemplateFixedTable"
import type { Choice } from "@/lib/templateLayout"
import { cn } from "@/lib/utils"
import { tableDesignerSchema, type FixedTable, type TableDesignerValues } from "@silabos/shared/schemas/template"

type ColumnDraft = TableDesignerValues["columns"][number]

const CELL_TYPES: Array<{ value: RepeatableTableCellType; label: string }> = [
  { value: "text", label: "Texto" },
  { value: "choice", label: "Elegir una" },
  { value: "number", label: "Número" },
]
const DECIMALS = ["0", "1", "2", "3"]
const BOOK_FIELDS = [
  { value: "author", label: "Autor" },
  { value: "title", label: "Título" },
  { value: "year", label: "Año" },
  { value: "place", label: "Ciudad" },
  { value: "publisher", label: "Editorial" },
  { value: "isbn", label: "ISBN" },
  { value: "call_number", label: "Signatura" },
  { value: "format", label: "Formato" },
]
const NO_BOOK_FIELD = "ninguno"
const NEW_HEADER = { background: "#4F81BD", color: "#FFFFFF", size: "", bold: true }
const EMPTY_HEADER = { background: null, color: null, size: "", bold: null }
const MARKS = [
  { value: "marca", label: "Con una X" },
  { value: "círculo", label: "Con un círculo" },
] as const
const NEW_BAND = "#E1E9F4"

const text = (value: number | null | undefined, fallback = ""): string => (value === null || value === undefined ? fallback : String(value))
const toColumn = (column: RepeatableTableColumn): ColumnDraft => ({
  ...column,
  options: column.options?.map((option) => ({ ...option })) ?? [],
  max_length: text(column.max_length, "1000"),
  multiline: column.multiline ?? false,
  maximum: text(column.maximum, "999.99"),
  decimals: text(column.decimals, "2"),
  width: text(column.width),
  catalog: column.catalog ?? "",
  option_columns: column.option_columns ?? false,
  heading: column.heading ?? "",
  display: column.display ?? "marca",
})
const blankColumn = (position: number): ColumnDraft => toColumn({ title: `Columna ${position}`, type: "text", max_length: 1000, multiline: false, width: null, required: false })
export type TableShape = "rows" | "entries" | "fixed"
export type EarlierList = { value: string; label: string }
const NEW_ENTRIES = { shape: "entries" as const, entry: { max_length: "1000", multiline: true, help: "" }, same_count_as: null }
type StoredCatalog = { list?: unknown; map?: Record<string, unknown> }
const catalogByColumn = (design: RepeatableTableDesign): Record<string, string> | null => {
  const catalog = design.extras?.catalog as StoredCatalog | undefined
  if (!catalog?.map || catalog.list !== design.list) return null
  const fields = Object.entries(catalog.map)
  const positions = fields.map(([, key]) => design.columns.findIndex((column) => column.key === key && column.type === "text"))
  if (positions.some((position, index) => position < 0 || (index > 0 && position <= positions[index - 1]!))) return null
  return Object.fromEntries(fields.map(([field, key]) => [String(key), field]))
}
const fixedValues = (kind: string, label: string, tables: FixedTable[], asked: Pick<RepeatableTableDesign, "group" | "questions" | "extras"> = {}): TableDesignerValues => ({
  kind, label, list: "", item: "", min: "", max: "", initial: "", band: null, columns: [], shape: "fixed", tables,
  ...(asked.group ? { group: asked.group } : {}),
  ...(asked.questions?.length ? { questions: asked.questions } : {}),
  ...(asked.extras ? { extras: asked.extras } : {}),
})

const fromDesign = (design: RepeatableTableDesign | null, shape: TableShape = "rows"): TableDesignerValues => {
  if (design?.shape === "fixed") return fixedValues(design.kind, design.label, design.tables ?? [], design)
  if (!design && shape === "fixed") return fixedValues("", "", [newFixedTable()])
  if (!design) {
    const base = { kind: "", label: "", list: "", min: "1", max: "20", initial: "1", band: null }
    return shape === "entries" ? { ...base, item: "entrada", columns: [], ...NEW_ENTRIES } : { ...base, item: "fila", columns: [blankColumn(1)], header: null, catalog: false }
  }
  const { entry, header, ...rest } = design
  const values = { ...rest, min: String(design.min), max: String(design.max), initial: String(design.initial), columns: design.columns.map(toColumn) }
  if (design.shape !== "entries") {
    const styled = header ? { background: header.background, color: header.color, size: text(header.size), bold: header.bold, sub_size: text(header.sub_size) } : null
    const catalog = catalogByColumn(design)
    if (!catalog) return { ...values, header: styled, catalog: false }
    const { catalog: _stored, ...extras } = design.extras ?? {}
    void _stored
    return { ...values, header: styled, catalog: true, extras, columns: values.columns.map((column) => ({ ...column, catalog: (column.key && catalog[column.key]) || "" })) }
  }
  return { ...values, entry: { max_length: text(entry?.max_length, "1000"), multiline: entry?.multiline ?? false, help: entry?.help ?? "" }, same_count_as: design.same_count_as ?? null }
}

const whole = (value: string): number | string => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim())
const optionsOf = (column: ColumnDraft): ResponseOption[] => (column.options ?? []).map((option, index) => ({ const: option.value ?? `o${index + 1}`, title: option.label }))
const optionColumns = (column: ColumnDraft): boolean => column.type === "choice" && Boolean(column.option_columns) && (column.options ?? []).length > 0
const markHint = (column: ColumnDraft): string => (column.display === "círculo" ? "○" : "X")
const cellHint = (column: ColumnDraft): string => {
  if (column.type === "choice") return (column.options ?? []).map((option) => option.label).filter(Boolean).join(" / ") || "Elegir una"
  if (column.type === "number") return "Número"
  return column.multiline ? "Texto, varias líneas" : "Texto"
}
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]))
  return value
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
const ANSWERS = [
  { value: "corta", label: "Respuesta corta" },
  { value: "parrafo", label: "Párrafo" },
  { value: "opciones", label: "Elegir una" },
  { value: "numero", label: "Número" },
]
const invalid = (messages: string[] | undefined): true | undefined => (messages ? true : undefined)
const SERVER_FIELDS = { columns: "columns.root" }

type TableDesignOptions = {
  templateId: string
  design: RepeatableTableDesign | null
  shape?: TableShape
  lists?: EarlierList[]
  takenKinds: string[]
  onApplied: (table: DesignedTable, created: boolean) => void
  onUnchanged: () => void
}

export function useTableDesign({ templateId, design, shape = "rows", lists = [], takenKinds, onApplied, onUnchanged }: TableDesignOptions) {
  const form = useSchemaForm(tableDesignerSchema, { defaultValues: fromDesign(design, shape), keepPeriods: true })
  const columns = useFieldArray({ control: form.control, name: "columns" })
  const draft = useWatch({ control: form.control }) as TableDesignerValues
  const busy = form.formState.isSubmitting
  const creating = design === null
  const entries = (design?.shape ?? shape) === "entries"
  const fixed = (design?.shape ?? shape) === "fixed"

  const friendly = (message: string): string => {
    const match = /\.catalog\.map\.([a-z_]+): /.exec(message)
    const catalog = design?.extras?.catalog as { map?: Record<string, string> } | undefined
    const key = match ? catalog?.map?.[match[1]!] : undefined
    const column = key ? design?.columns.find((item) => item.key === key) : undefined
    if (!column) return message
    return form.getValues("columns").some((item) => item.key === key)
      ? `La búsqueda en biblioteca usa la columna «${column.title}»: debe seguir siendo de texto.`
      : `La búsqueda en biblioteca usa la columna «${column.title}»: no se puede quitar.`
  }

  const apply = form.handleSubmit(async (converted) => {
    const body = converted as RepeatableTableDesign
    if (!creating && design && (same(body, design) || same(body, tableDesignerSchema.safeParse(fromDesign(design, shape)).data))) {
      onUnchanged()
      return
    }
    if (creating) body.kind = entries ? uniqueKey(`lista ${body.label}`, "lista", takenKinds).slice(0, 40) : uniqueKey(`tabla ${body.label}`, "tabla", takenKinds).slice(0, 40)
    try {
      const table = await designRepeatableTable(templateId, { ...body, ...(creating ? { new: true } : {}) })
      onApplied(table, creating)
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 422) {
        applyApiErrors(form.setError, failure, { fallback: failure.message, aliases: SERVER_FIELDS })
        const known = Object.keys(failure.errors).filter((path) => path !== "definition" && path !== "kind")
        const message = [...(failure.errors.definition ?? []).map(friendly), ...(failure.errors.kind ?? [])].join(" ") || (known.length ? null : failure.message)
        if (message) form.setError("root.server", { type: "server", message })
        else form.clearErrors("root.server")
      } else {
        form.setError("root.server", { type: "server", message: entries ? "No se pudo preparar la lista" : "No se pudo preparar la tabla" })
      }
    }
  })
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    if (busy) {
      event.preventDefault()
      return
    }
    void apply(event)
  }
  const reset = (): void => form.reset(fromDesign(design, shape))

  const applyNow = (): void => {
    if (!busy) void apply()
  }

  return { form, columns, draft, busy, creating, entries, fixed, lists, submit, reset, applyNow }
}

export type TableDesign = ReturnType<typeof useTableDesign>

export function TableDesignFields({ id, table, variables = [] }: { id: string; table: TableDesign; variables?: Choice[] }) {
  if (table.fixed) return <FixedTableFields id={id} table={table} variables={variables} />
  if (table.entries) return <ListDesignFields id={id} table={table} />
  return <RowsDesignFields id={id} table={table} />
}

function RowsDesignFields({ id, table }: { id: string; table: TableDesign }) {
  const { form, columns, draft } = table
  const [selected, setSelected] = useState<number | null>(null)
  const watchedColumns = draft.columns ?? []
  const errors = errorMap(form.formState.errors)
  const general = serverMessage(form.formState.errors) ?? null

  const addColumn = (): void => {
    columns.append(blankColumn(columns.fields.length + 1))
    setSelected(columns.fields.length)
  }
  const setOptions = (index: number, options: ResponseOption[]): void =>
    form.setValue(`columns.${index}.options`, options.map((option) => ({ value: option.const, label: option.title })))
  const errorOf = (path: string): string[] | undefined => errors[path]
  const columnErrors = (index: number, field: string): string[] | undefined => errors[`columns.${index}.${field}`]

  const previewRows = Math.max(1, Math.min(5, Number(whole(draft.initial ?? "")) || 1))
  const headStyle = headerPreview(draft.header, draft.header?.size)
  const optionStyle = headerPreview(draft.header, draft.header?.sub_size?.trim() ? draft.header.sub_size : draft.header?.size)
  const shown = columns.fields.map((row, index) => ({ row, column: watchedColumns[index] ?? row }))
  const grouped = shown.some(({ column }) => optionColumns(column))
  const selectedColumn = typeof selected === "number" && selected < columns.fields.length ? selected : null
  const headClass = (index: number): string => cn("cursor-pointer whitespace-normal bg-muted transition-interactive hover:bg-accent", selectedColumn === index && "bg-accent shadow-[inset_0_0_0_2px_var(--ring)]")

  return (
    <>
      {general ? (
        <Alert variant="destructive" role="alert" data-table-designer-error>
          <AlertDescription>{general}</AlertDescription>
        </Alert>
      ) : null}
      <section className="flex flex-col gap-2" aria-label="Vista previa de la tabla">
        <Table data-table-preview>
          <TableHeader>
            <TableRow>
              {shown.map(({ row, column }, index) =>
                optionColumns(column) ? (
                  <TableHead key={row.id} colSpan={(column.options ?? []).length} className={headClass(index)} onClick={() => setSelected(index)} data-column-head={index}>
                    {column.heading?.trim() || column.title || "Sin nombre"}
                    {column.required ? <span className="text-destructive-text" aria-label="obligatoria"> *</span> : null}
                  </TableHead>
                ) : (
                  <TableHead key={row.id} rowSpan={grouped ? 2 : undefined} className={headClass(index)} onClick={() => setSelected(index)} data-column-head={index}>
                    {column.title || "Sin nombre"}
                    {column.required ? <span className="text-destructive-text" aria-label="obligatoria"> *</span> : null}
                  </TableHead>
                ),
              )}
              <TableHead rowSpan={grouped ? 2 : undefined} className="w-12 bg-muted">
                <IconTooltip label="Agregar columna">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Agregar columna" disabled={columns.fields.length >= 24} data-table-add-column onClick={addColumn}>
                    <Plus aria-hidden="true" />
                  </Button>
                </IconTooltip>
              </TableHead>
            </TableRow>
            {grouped ? (
              <TableRow>
                {shown.filter(({ column }) => optionColumns(column)).flatMap(({ row, column }) =>
                  (column.options ?? []).map((option, position) => (
                    <TableHead key={`${row.id}-${position}`} className="bg-muted text-center font-normal">{option.label || "Sin texto"}</TableHead>
                  )),
                )}
              </TableRow>
            ) : null}
          </TableHeader>
          <TableBody>
            {Array.from({ length: previewRows }, (_, row) => (
              <TableRow key={row} style={draft.band && row % 2 === 1 ? { backgroundColor: draft.band } : undefined}>
                {shown.flatMap(({ row, column }) =>
                  optionColumns(column)
                    ? (column.options ?? []).map((_option, position) => <TableCell key={`${row.id}-${position}`} className="text-center text-muted-foreground">{position === 0 ? markHint(column) : ""}</TableCell>)
                    : [<TableCell key={row.id} className="text-muted-foreground">{cellHint(column)}</TableCell>],
                )}
                <TableCell />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      {selectedColumn !== null && columns.fields[selectedColumn] ? (
        <div data-cell-panel className="min-[1500px]:fixed min-[1500px]:top-16 min-[1500px]:right-4 min-[1500px]:z-20 min-[1500px]:w-80">
          <div className="flex flex-col gap-4 rounded-lg border bg-card p-3 shadow-sm min-[1500px]:max-h-[calc(100dvh-5rem)] min-[1500px]:overflow-y-auto">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{`Columna ${selectedColumn + 1}`}</p>
              <IconTooltip label="Cerrar">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={() => setSelected(null)}>
                  <X aria-hidden="true" />
                </Button>
              </IconTooltip>
            </div>
            <FieldError errors={errorOf("columns.root")} />
            {columns.fields.map((row, index) => {
              if (index !== selectedColumn) return null
              const column = watchedColumns[index] ?? row
              const answer = column.type === "number" ? "numero" : column.type === "choice" ? "opciones" : column.multiline ? "parrafo" : "corta"
              const setAnswer = (next: string): void => {
                const path = `columns.${index}` as const
                if (next === "corta" || next === "parrafo") {
                  form.setValue(`${path}.type`, "text", { shouldDirty: true })
                  form.setValue(`${path}.multiline`, next === "parrafo", { shouldDirty: true })
                } else if (next === "numero") {
                  form.setValue(`${path}.type`, "number", { shouldDirty: true })
                } else {
                  form.setValue(`${path}.type`, "choice", { shouldDirty: true })
                  if (!(column.options ?? []).length) form.setValue(`${path}.options`, [{ value: "opcion_1", label: "Opción 1" }], { shouldDirty: true })
                }
              }
              return (
                <div key={row.id} className="flex flex-col gap-3" data-table-column>
                  <Field data-invalid={invalid(columnErrors(index, "title"))}>
                    <FieldLabel htmlFor={`${id}-title-${row.id}`}>Pregunta</FieldLabel>
                    <Input id={`${id}-title-${row.id}`} {...form.register(`columns.${index}.title`)} maxLength={300} data-column-title />
                    <FieldError errors={columnErrors(index, "title")} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-type-${row.id}`}>Tipo</FieldLabel>
                    <NativeSelect id={`${id}-type-${row.id}`} value={answer} data-column-type onChange={(event) => setAnswer(event.target.value)}>
                      {ANSWERS.map((item) => <NativeSelectOption key={item.value} value={item.value}>{item.label}</NativeSelectOption>)}
                    </NativeSelect>
                  </Field>
                  {column.type === "choice" ? (
                    <Field data-invalid={invalid(columnErrors(index, "options"))}>
                      <FieldLabel>Opciones</FieldLabel>
                      <ResponseOptionsEditor value={optionsOf(column)} onValueChange={(options) => setOptions(index, options)} />
                      <FieldError errors={columnErrors(index, "options")} />
                    </Field>
                  ) : null}
                  <Field orientation="horizontal" className="w-fit">
                    <Controller control={form.control} name={`columns.${index}.required`} render={({ field }) => <Switch id={`${id}-required-${row.id}`} checked={field.value} data-column-required onCheckedChange={field.onChange} />} />
                    <FieldLabel htmlFor={`${id}-required-${row.id}`}>Obligatoria</FieldLabel>
                  </Field>
                  <div className="flex items-center gap-0.5">
                    <IconTooltip label="Mover a la izquierda">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Mover a la izquierda" disabled={index === 0} onClick={() => { columns.move(index, index - 1); setSelected(index - 1) }}>
                        <ArrowUp className="-rotate-90" aria-hidden="true" />
                      </Button>
                    </IconTooltip>
                    <IconTooltip label="Mover a la derecha">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Mover a la derecha" disabled={index === columns.fields.length - 1} onClick={() => { columns.move(index, index + 1); setSelected(index + 1) }}>
                        <ArrowDown className="-rotate-90" aria-hidden="true" />
                      </Button>
                    </IconTooltip>
                    <IconTooltip label="Quitar columna">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar columna" disabled={columns.fields.length === 1} data-column-remove onClick={() => { columns.remove(index); setSelected(null) }}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </IconTooltip>
                  </div>
                </div>
              )
            })}
            <div className="flex flex-col gap-4 border-t pt-4" data-table-options>
              <p className="text-sm font-medium">Tabla</p>
      <FieldGroup className="flex flex-col gap-4">
        <Field data-invalid={invalid(errorOf("label"))}>
          <FieldLabel htmlFor={`${id}-label`}>Título de la tabla</FieldLabel>
          <Input id={`${id}-label`} {...form.register("label")} maxLength={120} data-table-label />
          <FieldError errors={errorOf("label")} />
        </Field>
        <Field data-invalid={invalid(errorOf("item"))}>
          <FieldLabel htmlFor={`${id}-item`}>Cada fila se llama</FieldLabel>
          <Input id={`${id}-item`} {...form.register("item")} maxLength={60} data-table-item />
          <FieldDescription>En singular, por ejemplo «práctica»</FieldDescription>
          <FieldError errors={errorOf("item")} />
        </Field>
      </FieldGroup>
      <FieldGroup className="grid grid-cols-3 gap-2">
        <Field data-invalid={invalid(errorOf("min"))}>
          <FieldLabel htmlFor={`${id}-min`}>Mínimo de filas</FieldLabel>
          <Input id={`${id}-min`} {...form.register("min")} inputMode="numeric" data-table-min />
          <FieldError errors={errorOf("min")} />
        </Field>
        <Field data-invalid={invalid(errorOf("max"))}>
          <FieldLabel htmlFor={`${id}-max`}>Máximo de filas</FieldLabel>
          <Input id={`${id}-max`} {...form.register("max")} inputMode="numeric" data-table-max />
          <FieldError errors={errorOf("max")} />
        </Field>
        <Field data-invalid={invalid(errorOf("initial"))}>
          <FieldLabel htmlFor={`${id}-initial`}>Filas al empezar</FieldLabel>
          <Input id={`${id}-initial`} {...form.register("initial")} inputMode="numeric" data-table-initial />
          <FieldError errors={errorOf("initial")} />
        </Field>
      </FieldGroup>


            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

const widthOf = (column: ColumnDraft): CSSProperties => (/^\d+$/.test(column.width.trim()) ? { width: `${column.width.trim()}px` } : {})
const headerPreview = (header: TableDesignerValues["header"], points: string | undefined): CSSProperties => {
  if (!header) return {}
  const size = Number((points ?? "").trim().replace(",", "."))
  return {
    ...(header.background ? { backgroundColor: header.background } : {}),
    ...(header.color ? { color: header.color } : {}),
    ...(size >= 6 && size <= 72 ? { fontSize: `${size}pt` } : {}),
    ...(header.bold === null || header.bold === undefined ? {} : { fontWeight: header.bold ? "bold" : "normal" }),
  }
}

function ColorField({ id, label, value, name, onChange }: { id: string; label: string; value: string; name: string; onChange: (value: string) => void }) {
  return (
    <Field className="w-fit">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input id={id} type="color" value={value.toLowerCase()} className="h-9 w-14 cursor-pointer rounded-md border border-input bg-control p-1 focus-ring" {...{ [name]: "" }} onInput={(event) => onChange(event.currentTarget.value.toUpperCase())} onChange={(event) => onChange(event.target.value.toUpperCase())} />
    </Field>
  )
}

function TableStyleFields({ id, table }: { id: string; table: TableDesign }) {
  const { form, draft } = table
  const errors = errorMap(form.formState.errors)
  const header = draft.header ?? null
  const colored = header !== null && (header.background !== null || header.color !== null || header.bold !== null)
  const grouped = (draft.columns ?? []).some((column) => column.type === "choice" && column.option_columns)
  const set = (name: "header" | "band", value: TableDesignerValues["header"] | string | null): void => form.setValue(name, value as never, { shouldDirty: true })
  const sized = (next: NonNullable<TableDesignerValues["header"]>): boolean => next.size.trim() !== "" || (next.sub_size ?? "").trim() !== ""
  const setHeader = (change: Partial<NonNullable<TableDesignerValues["header"]>>): void => {
    const next = { ...(header ?? EMPTY_HEADER), ...change }
    set("header", next.background !== null || next.color !== null || next.bold !== null || sized(next) ? next : null)
  }
  const setColored = (on: boolean): void =>
    setHeader(on ? { background: NEW_HEADER.background, color: NEW_HEADER.color, bold: NEW_HEADER.bold } : { background: null, color: null, bold: null })
  const errorOf = (path: string): string[] | undefined => errors[path]

  return (
    <section className="flex flex-col gap-3" aria-label="Estilo de la tabla">
      <h3 className="text-sm font-medium">Estilo</h3>
      <div className="flex flex-wrap items-start gap-4">
        <Field className="w-36" data-invalid={invalid(errorOf("header.size"))}>
          <FieldLabel htmlFor={`${id}-header-size`}>Tamaño de letra</FieldLabel>
          <Input id={`${id}-header-size`} value={header?.size ?? ""} onChange={(event) => setHeader({ size: event.target.value })} inputMode="decimal" placeholder="Normal" data-header-size />
          <FieldError errors={errorOf("header.size")} />
        </Field>
        {grouped ? (
          <Field className="w-44" data-invalid={invalid(errorOf("header.sub_size"))}>
            <FieldLabel htmlFor={`${id}-header-sub-size`}>Tamaño de las opciones</FieldLabel>
            <Input id={`${id}-header-sub-size`} value={header?.sub_size ?? ""} onChange={(event) => setHeader({ sub_size: event.target.value })} inputMode="decimal" placeholder="Igual" data-header-sub-size />
            <FieldError errors={errorOf("header.sub_size")} />
          </Field>
        ) : null}
      </div>
      <Field orientation="horizontal" className="w-fit">
        <Switch id={`${id}-header-style`} checked={colored} data-header-style onCheckedChange={setColored} />
        <FieldLabel htmlFor={`${id}-header-style`}>Encabezado con color</FieldLabel>
      </Field>
      {colored ? (
        <div className="flex flex-wrap items-start gap-4">
          <ColorField id={`${id}-header-background`} label="Fondo" name="data-header-background" value={header.background ?? "#FFFFFF"} onChange={(background) => setHeader({ background })} />
          <ColorField id={`${id}-header-color`} label="Letra" name="data-header-color" value={header.color ?? "#000000"} onChange={(color) => setHeader({ color })} />
          <Field orientation="horizontal" className="w-fit self-end pb-2">
            <Switch id={`${id}-header-bold`} checked={header.bold === true} data-header-bold onCheckedChange={(bold) => setHeader({ bold })} />
            <FieldLabel htmlFor={`${id}-header-bold`}>Negrita</FieldLabel>
          </Field>
        </div>
      ) : null}
      <FieldError errors={[...(errorOf("header.background") ?? []), ...(errorOf("header.color") ?? []), ...(errorOf("header.bold") ?? [])]} />
      <div className="flex flex-wrap items-end gap-4">
        <Field orientation="horizontal" className="w-fit pb-2">
          <Switch id={`${id}-band`} checked={Boolean(draft.band)} data-band onCheckedChange={(on) => set("band", on ? NEW_BAND : null)} />
          <FieldLabel htmlFor={`${id}-band`}>Filas alternas de color</FieldLabel>
        </Field>
        {draft.band ? <ColorField id={`${id}-band-color`} label="Color" name="data-band-color" value={draft.band} onChange={(band) => set("band", band)} /> : null}
      </div>
      <FieldError errors={errorOf("band")} />
    </section>
  )
}

const LIST_MISSING = "Lista que ya no está antes de esta"

function ListDesignFields({ id, table }: { id: string; table: TableDesign }) {
  const { form, draft, lists } = table
  const errors = errorMap(form.formState.errors)
  const general = serverMessage(form.formState.errors) ?? null
  const errorOf = (path: string): string[] | undefined => errors[path]
  const linked = draft.same_count_as ?? null
  const choices = linked && !lists.some((list) => list.value === linked) ? [...lists, { value: linked, label: LIST_MISSING }] : lists
  const item = (draft.item ?? "").trim() || "entrada"
  const previewRows = Math.max(1, Math.min(5, Number(whole(draft.initial ?? "")) || 1))
  const setLinked = (on: boolean): void => form.setValue("same_count_as", on ? (lists.length === 1 ? lists[0]!.value : "") : null, { shouldDirty: true })

  return (
    <>
      {general ? (
        <Alert variant="destructive" role="alert" data-table-designer-error>
          <AlertDescription>{general}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5 p-2" data-list-preview>
        {Array.from({ length: previewRows }, (_, row) => (
          <span key={row} className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true">•</span>
            <span className="flex-1 border-b border-dashed pb-1">{(draft.entry?.help ?? "").trim() || `Respuesta ${row + 1}`}</span>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          <span>Entre</span>
          <Input aria-label="Mínimo de respuestas" {...form.register("min")} inputMode="numeric" className="h-8 w-16" data-table-min />
          <span>y</span>
          <Input aria-label="Máximo de respuestas" {...form.register("max")} inputMode="numeric" className="h-8 w-16" data-table-max />
          <span>respuestas</span>
        </span>
        <Field orientation="horizontal" className="w-fit">
          <Controller control={form.control} name="entry.multiline" render={({ field }) => <Switch id={`${id}-entry-multiline`} checked={field.value ?? false} data-entry-multiline onCheckedChange={field.onChange} />} />
          <FieldLabel htmlFor={`${id}-entry-multiline`}>Respuestas largas</FieldLabel>
        </Field>
        {lists.length || linked ? (
          <span className="flex items-center gap-2">
            <span>Tantas como</span>
            <NativeSelect aria-label="Misma cantidad que otra lista" value={linked ?? ""} className="h-8" data-same-count-list onChange={(event) => form.setValue("same_count_as", event.target.value || null, { shouldDirty: true })}>
              <NativeSelectOption value="">(libre)</NativeSelectOption>
              {choices.map((list) => <NativeSelectOption key={list.value} value={list.value}>{list.label}</NativeSelectOption>)}
            </NativeSelect>
          </span>
        ) : null}
      </div>
      <FieldError errors={[...(errorOf("min") ?? []), ...(errorOf("max") ?? []), ...(errorOf("same_count_as") ?? []), ...(errorOf("entry.max_length") ?? []), ...(errorOf("label") ?? []), ...(errorOf("item") ?? [])]} />
    </>
  )
}
