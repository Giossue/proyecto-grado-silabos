"use client"

import { Check, SlidersHorizontal, Undo2 } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import type { AppliedTableCode, TemplatePayload } from "@/api/template"
import { INVALID_CONTROL, useBlockCode } from "@/components/domain/configuration/TemplateBlockProperties"
import { TemplateFormTableMore } from "@/components/domain/configuration/TemplateFormTableMore"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { isObject } from "@/lib/templateCode"
import { withProperty, type JsonObject } from "@/lib/templateSchema"

type TemplateFormTableSimpleProps = {
  draft: TemplateDraft
  kind: string
  name: string
  active: boolean
  variables?: TemplatePayload["variables"]
}

type Datum = { keys: string[]; field: JsonObject; titled: boolean; required: boolean; help: boolean }
type Rows = { keys: string[]; field: JsonObject; entry: Datum | null; data: Datum[]; lists: Rows[] }
type Outline = { data: Datum[]; lists: Rows[] }
type Errors = Record<string, string[]>
type Change = (keys: string[], next: unknown) => void
type Shared = { errors: Errors; disabled: boolean; onChange: Change }

const TEXTS = ["texto", "texto largo"]
const HELPED = [...TEXTS, "número", "horas"]
const FILL_NOTE = "Aquí cambia lo que ve el docente al llenar. Encabezados, totales y filas fijas conservan el diseño de la UEB."
const FIXED_NOTE = "Esta tabla conserva el diseño de la UEB. Sus ajustes están en «Más ajustes»."
const DATA_HINT = "El docente ve estos títulos y la ayuda de ejemplo al llenar. El documento usa los títulos de la UEB"
const ENTRY_HINT = "El docente ve la ayuda de ejemplo en la casilla vacía"
const MORE_HINT = "Corríjalos en «Más ajustes»."

const datum = (keys: string[], field: JsonObject, titled = true): Datum => ({
  keys,
  field,
  titled,
  required: TEXTS.includes(String(field.tipo)),
  help: HELPED.includes(String(field.tipo)),
})

function collect(fields: unknown, keys: string[], into: Outline): void {
  if (!isObject(fields)) return
  for (const [key, field] of Object.entries(fields)) {
    if (!isObject(field)) continue
    const at = [...keys, key]
    if (field.tipo === "lista") into.lists.push(rowsOf(field, at))
    else if (field.tipo === "grupo") collect(field.campos, [...at, "campos"], into)
    else into.data.push(datum(at, field))
  }
}

function rowsOf(field: JsonObject, keys: string[]): Rows {
  const inner: Outline = { data: [], lists: [] }
  collect(field.campos, [...keys, "campos"], inner)
  const element = field.elemento
  let entry: Datum | null = null
  if (isObject(element)) {
    if (element.tipo === "lista") inner.lists.push(rowsOf(element, [...keys, "elemento"]))
    else if (element.tipo === "grupo") collect(element.campos, [...keys, "elemento", "campos"], inner)
    else entry = datum([...keys, "elemento"], element, false)
  }
  return { keys, field, entry, data: inner.data, lists: inner.lists }
}

const outlineOf = (code: JsonObject): Outline => {
  const shape: Outline = { data: [], lists: [] }
  collect(code.campos, ["campos"], shape)
  return shape
}

const pathOf = (keys: string[]): string => keys.join(".")

const datumPaths = (item: Datum): string[] => {
  const path = pathOf(item.keys)
  return [path, ...(item.titled ? [`${path}.titulo`] : []), ...(item.required ? [`${path}.min_caracteres`] : []), ...(item.help ? [`${path}.ayuda`] : [])]
}

const rowsPaths = (rows: Rows): string[] => {
  const path = pathOf(rows.keys)
  return [path, `${path}.titulo`, `${path}.minimo`, `${path}.maximo`, ...(rows.entry ? datumPaths(rows.entry) : []), ...rows.data.flatMap(datumPaths), ...rows.lists.flatMap(rowsPaths)]
}

const setAt = (object: JsonObject, keys: string[], next: unknown): JsonObject => {
  const [key, ...rest] = keys
  if (key === undefined) return object
  if (!rest.length) return withProperty(object, key, next)
  const inner = object[key]
  return withProperty(object, key, setAt(isObject(inner) ? (inner as JsonObject) : {}, rest, next))
}

const plain = (messages: string[] = []): string[] => messages.map((message) => message.replace(/^tablas\.[^\s:]+: /, ""))
const textOf = (value: unknown): string => (typeof value === "string" ? value : "")

function TextControl({ keys, label, value, help, multiline = false, errors, disabled, onChange }: Shared & { keys: string[]; label: string; value: unknown; help?: string; multiline?: boolean }) {
  const id = useId()
  const path = pathOf(keys)
  const shown = plain(errors[path])
  const change = (text: string): void => onChange(keys, text === "" ? undefined : text)
  return (
    <Field data-path={path} data-invalid={shown.length > 0}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea id={id} value={textOf(value)} disabled={disabled} onChange={(event) => change(event.target.value)} />
      ) : (
        <Input id={id} value={textOf(value)} disabled={disabled} onChange={(event) => change(event.target.value)} />
      )}
      {help ? <FieldDescription>{help}</FieldDescription> : null}
      <FieldError errors={shown} />
    </Field>
  )
}

function NumberControl({ keys, label, value, errors, disabled, onChange }: Shared & { keys: string[]; label: string; value: unknown }) {
  const id = useId()
  const path = pathOf(keys)
  const shown = plain(errors[path])
  return (
    <Field data-path={path} data-invalid={shown.length > 0} className="w-44">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        step={1}
        value={typeof value === "number" || typeof value === "string" ? String(value) : ""}
        disabled={disabled}
        onChange={(event) => onChange(keys, event.target.value === "" ? undefined : Number(event.target.value))}
      />
      <FieldError errors={shown} />
    </Field>
  )
}

const columnName = (item: Datum): string => textOf(item.field.titulo).trim() || "esta columna"

function CellText({ keys, label, value, multiline = false, errors, disabled, onChange, extra = [] }: Shared & { keys: string[]; label: string; value: unknown; multiline?: boolean; extra?: string[] }) {
  const path = pathOf(keys)
  const shown = [...plain(errors[path]), ...extra]
  const change = (text: string): void => onChange(keys, text === "" ? undefined : text)
  return (
    <Field data-path={path} data-invalid={shown.length > 0} className="gap-1">
      {multiline ? (
        <Textarea aria-label={label} className="min-h-9" rows={1} value={textOf(value)} disabled={disabled} onChange={(event) => change(event.target.value)} />
      ) : (
        <Input aria-label={label} value={textOf(value)} disabled={disabled} onChange={(event) => change(event.target.value)} />
      )}
      <FieldError errors={shown} />
    </Field>
  )
}

function CellRequired({ keys, label, value, errors, disabled, onChange }: Shared & { keys: string[]; label: string; value: unknown }) {
  const path = pathOf(keys)
  const shown = plain(errors[path])
  return (
    <Field orientation="horizontal" data-path={path} data-invalid={shown.length > 0} className="flex-wrap gap-1 pt-2">
      <Switch aria-label={label} checked={value === 1} disabled={disabled} onCheckedChange={(checked) => onChange(keys, checked ? 1 : undefined)} />
      <FieldError errors={shown} />
    </Field>
  )
}

function DatumRow({ item, columns, shared }: { item: Datum; columns: { titled: boolean; required: boolean; help: boolean }; shared: Shared }) {
  const path = pathOf(item.keys)
  const name = columnName(item)
  const own = plain(shared.errors[path])
  return (
    <TableRow data-card-datum data-path={path}>
      {columns.titled ? (
        <TableCell className="align-top">
          {item.titled ? <CellText {...shared} keys={[...item.keys, "titulo"]} label="Título de la columna" value={item.field.titulo} extra={own} /> : null}
        </TableCell>
      ) : null}
      {columns.required ? (
        <TableCell className="align-top">
          {item.required ? <CellRequired {...shared} keys={[...item.keys, "min_caracteres"]} label={`Obligatoria: ${name}`} value={item.field.min_caracteres} /> : <span className="text-muted-foreground">—</span>}
          {columns.titled || columns.help ? null : <FieldError errors={own} />}
        </TableCell>
      ) : null}
      {columns.help ? (
        <TableCell className="align-top">
          {item.help ? <CellText {...shared} keys={[...item.keys, "ayuda"]} label={`Ayuda: ${name}`} value={item.field.ayuda} multiline extra={columns.titled ? [] : own} /> : <span className="text-muted-foreground">—</span>}
        </TableCell>
      ) : null}
    </TableRow>
  )
}

function DataList({ legend, hint, data, shared }: { legend: string; hint: string; data: Datum[]; shared: Shared }) {
  const columns = { titled: data.some((item) => item.titled), required: data.some((item) => item.required), help: data.some((item) => item.help) }
  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label" className="mb-0">{legend}</FieldLegend>
      <FieldDescription>{hint}</FieldDescription>
      <Table label={legend} cards={false}>
        <TableHeader>
          <TableRow>
            {columns.titled ? <TableHead className="w-2/5">Columna</TableHead> : null}
            {columns.required ? <TableHead className="w-28">Obligatoria</TableHead> : null}
            {columns.help ? <TableHead>Ayuda</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((item) => <DatumRow key={pathOf(item.keys)} item={item} columns={columns} shared={shared} />)}
        </TableBody>
      </Table>
    </FieldSet>
  )
}

function RowsControls({ rows, parent, shared }: { rows: Rows; parent: string | null; shared: Shared }) {
  const path = pathOf(rows.keys)
  const title = textOf(rows.field.titulo).trim()
  const noun = rows.entry ? "entradas" : "filas"
  const legend = parent ? `Filas de cada ${parent}` : rows.entry ? "Entradas" : "Filas"
  return (
    <FieldSet className="gap-4" data-card-list data-path={path}>
      <FieldLegend variant="label" className="mb-0">{legend}</FieldLegend>
      <TextControl
        {...shared}
        keys={[...rows.keys, "titulo"]}
        label={rows.entry ? "Cada entrada se llama" : "Cada fila se llama"}
        value={rows.field.titulo}
        help={title ? `El docente pulsa «Agregar ${title}»` : undefined}
      />
      <div className="flex flex-wrap gap-3">
        <NumberControl {...shared} keys={[...rows.keys, "minimo"]} label={`Mínimo de ${noun}`} value={rows.field.minimo} />
        <NumberControl {...shared} keys={[...rows.keys, "maximo"]} label={`Máximo de ${noun}`} value={rows.field.maximo} />
      </div>
      <FieldError errors={plain(shared.errors[path])} />
      {rows.entry ? <DataList legend={`Cada ${title || "entrada"}`} hint={ENTRY_HINT} data={[rows.entry]} shared={shared} /> : null}
      {rows.data.length ? <DataList legend="Columnas" hint={DATA_HINT} data={rows.data} shared={shared} /> : null}
      {rows.lists.map((inner) => <RowsControls key={pathOf(inner.keys)} rows={inner} parent={title || "fila"} shared={shared} />)}
    </FieldSet>
  )
}

export function TemplateFormTableSimple({ draft, kind, name, active, variables }: TemplateFormTableSimpleProps) {
  const container = useRef<HTMLFormElement>(null)
  const [more, setMore] = useState(false)
  const payload = useStableCallback(() => draft.payload())
  const applyCode = useStableCallback((table: AppliedTableCode): void => draft.applyTableCode(table))
  const disabled = !draft.editable
  const code = useBlockCode({ templateId: draft.templateId, target: { kind: "table", key: kind, name }, active, disabled, draft: payload, draftVersion: draft.version, onTable: applyCode })
  const { value, ready, dirty, failure, errors, applying } = code
  const shape = ready && value ? outlineOf(value) : null
  const shown = new Set(shape ? [...shape.data.flatMap(datumPaths), ...shape.lists.flatMap(rowsPaths)] : [])
  const hidden = [...Object.entries(errors.at).flatMap(([path, messages]) => (shown.has(path) ? [] : plain(messages))), ...plain(errors.rest)]
  const change: Change = (keys, next) => {
    if (value) code.setValue(setAt(value, keys, next))
  }
  const shared: Shared = { errors: errors.at, disabled, onChange: change }

  useEffect(() => {
    if (more || !Object.keys(errors.at).length) return
    container.current?.querySelector<HTMLElement>(INVALID_CONTROL)?.focus()
  }, [errors, more])

  return (
    <div className="flex min-w-0 flex-col gap-4" data-card-simple={kind}>
      <form
        ref={container}
        noValidate
        aria-label={`Datos de la tabla ${name}`}
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void code.apply()
        }}
      >
        {shape ? <p className="text-sm text-muted-foreground" data-card-fixed>{shape.data.length || shape.lists.length ? FILL_NOTE : FIXED_NOTE}</p> : null}
        {failure ? (
          <Alert variant="destructive" role="alert" data-card-errors>
            <AlertDescription>
              {failure}
              {hidden.length ? (
                <>
                  <ul className="mt-1 list-disc pl-5">
                    {hidden.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                  {MORE_HINT}
                </>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        {shape ? (
          <>
            {shape.data.length ? <DataList legend="Datos" hint={DATA_HINT} data={shape.data} shared={shared} /> : null}
            {shape.lists.map((rows) => <RowsControls key={pathOf(rows.keys)} rows={rows} parent={null} shared={shared} />)}
          </>
        ) : failure ? null : (
          <div className="flex flex-col gap-3" data-card-loading>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {dirty ? <span className="text-sm text-muted-foreground" data-card-pending>Hay cambios sin aplicar.</span> : null}
          <span className="flex-1" />
          <Button type="button" variant="outline" size="sm" disabled={!ready} onClick={() => setMore(true)}>
            <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
            Más ajustes
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={!dirty || applying} onClick={code.discard}>
            <Undo2 data-icon="inline-start" aria-hidden="true" />
            Descartar
          </Button>
          <Button type="submit" size="sm" disabled={!ready || applying || disabled}>
            {applying ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
            Aplicar
          </Button>
        </div>
      </form>
      <TemplateFormTableMore open={more} onOpenChange={setMore} draft={draft} kind={kind} name={name} code={code} variables={variables} disabled={disabled} />
    </div>
  )
}
