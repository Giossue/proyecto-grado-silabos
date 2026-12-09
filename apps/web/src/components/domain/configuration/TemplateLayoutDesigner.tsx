"use client"

import { Braces, Check, SlidersHorizontal, Undo2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { applyTemplateBlockCode, getTemplateBlockCode } from "@/api/template"
import type { AppliedTableCode, TemplateCodeCatalog, TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { codeTargetId, type TemplateCodeTarget } from "@/components/domain/configuration/TemplateBlockCode"
import { TemplateLayoutCellTools, type GridPosition } from "@/components/domain/configuration/TemplateLayoutCellTools"
import { TemplateLayoutGrid, type CellSelection } from "@/components/domain/configuration/TemplateLayoutGrid"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { isObject } from "@/lib/templateCode"
import { cellKey, designTables, fieldsOf, placeCells, placeLayoutErrors, rowsOf, tableAt, withTable, type LayoutErrors, type LayoutTable } from "@/lib/templateLayout"
import type { JsonObject } from "@/lib/templateSchema"
import { toast } from "@/lib/toast"

type Loaded = { id: string; version: string; value: JsonObject; catalog: TemplateCodeCatalog }

type TemplateLayoutDesignerProps = {
  templateId: string
  targets: TemplateCodeTarget[]
  chosen: string | null
  active: boolean
  disabled: boolean
  draft: () => TemplateDraftPayload
  draftVersion: string
  variables?: TemplatePayload["variables"]
  onChoose: (id: string) => void
  onTable: (table: AppliedTableCode) => void
  onCode: () => void
  onProperties: () => void
}

const NO_ERRORS: LayoutErrors = { cells: {}, rows: {}, rest: [] }
const LIST_LOOKS: Record<string, { look: string; each: string }> = {
  "lista_viñetas": { look: "con viñetas", each: "una" },
  "lista_numerada": { look: "numerada", each: "con un número" },
}

type FoundList = { tipo: string; list: string | null }

const firstList = (nodes: unknown, list: string | null): FoundList | null => {
  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (!isObject(node)) continue
    if (typeof node.tipo === "string" && LIST_LOOKS[node.tipo]) return { tipo: node.tipo, list }
    const inner = node.tipo === "repeticion" ? firstList(node.contenido, typeof node.por === "string" ? node.por : list) : node.tipo === "grupo" ? firstList(node.contenido, list) : null
    if (inner) return inner
  }
  return null
}

const listSentence = (code: JsonObject): string | null => {
  const found = firstList(code["diseño"], null)
  if (!found) return null
  const { look, each } = LIST_LOOKS[found.tipo]!
  const item = found.list ? fieldsOf(code.campos).find((field) => field.key === found.list)?.title : undefined
  return item ? `Se imprime como una lista ${look}, ${each} por cada ${item} que escribe el docente.` : `Se imprime como una lista ${look}.`
}

export function TemplateLayoutDesigner({ templateId, targets, chosen, active, disabled, draft, draftVersion, variables, onChoose, onTable, onCode, onProperties }: TemplateLayoutDesignerProps) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [value, setValue] = useState<JsonObject | null>(null)
  const [tableIndex, setTableIndex] = useState(0)
  const [selected, setSelected] = useState<CellSelection | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [errors, setErrors] = useState<LayoutErrors>(NO_ERRORS)
  const [applying, setApplying] = useState(false)
  const container = useRef<HTMLFormElement>(null)
  const pendingFocus = useRef<CellSelection | null>(null)
  const target = targets.find((item) => codeTargetId(item) === chosen) ?? targets[0] ?? null
  const targetId = target ? codeTargetId(target) : null
  const dirty = loaded !== null && loaded.id === targetId && JSON.stringify(value) !== JSON.stringify(loaded.value)
  const stale = loaded === null || loaded.id !== targetId || (loaded.version !== draftVersion && !dirty)
  const choices = (variables ?? []).map((variable) => ({ value: variable.key, label: variable.label || variable.key }))
  const ready = loaded !== null && value !== null && loaded.id === targetId
  const tables = ready ? designTables(value) : []
  const current = tables[Math.min(tableIndex, tables.length - 1)] ?? null
  const table = current && value ? tableAt(value, current.path) : null
  const rows = table ? rowsOf(table) : []
  const list = ready && !table && value ? listSentence(value) : null
  const editable = !ready || table !== null
  const selection = selected && rows[selected.row] && Array.isArray(rows[selected.row]!.celdas) && (rows[selected.row]!.celdas as unknown[])[selected.index] !== undefined ? selected : rows.length ? { row: 0, index: 0 } : null

  useEffect(() => {
    if (!active || !target || !stale) return
    let current = true
    const id = codeTargetId(target)
    getTemplateBlockCode(templateId, draft(), { table: target.key })
      .then((result) => {
        if (!current) return
        const code = isObject(result.code) ? (result.code as JsonObject) : {}
        setLoaded({ id, version: draftVersion, value: code, catalog: result.catalog })
        setValue(code)
        setFailure(null)
        setErrors(NO_ERRORS)
      })
      .catch((reason: unknown) => {
        if (!current) return
        setLoaded(null)
        setValue(null)
        setErrors(NO_ERRORS)
        setFailure(reason instanceof ApiError ? "No se pudo mostrar el diseño: corrija primero el borrador" : "No se pudo mostrar el diseño")
      })
    return () => {
      current = false
    }
  }, [active, target?.key, stale, templateId, draftVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  const focusCell = (cell: CellSelection): void => {
    container.current?.querySelector<HTMLElement>(`[data-cell="${cellKey(cell.row, cell.index)}"]`)?.focus()
  }

  useEffect(() => {
    if (!pendingFocus.current) return
    focusCell(pendingFocus.current)
    pendingFocus.current = null
  })

  const choose = (id: string): void => {
    onChoose(id)
    setTableIndex(0)
    setSelected(null)
    setFailure(null)
    setErrors(NO_ERRORS)
  }

  const changeTable = (next: LayoutTable, position: GridPosition): void => {
    if (!value || !current) return
    setValue(withTable(value, current.path, next))
    const placement = placeCells(rowsOf(next))
    const found = placement.at(Math.max(0, position.row), Math.max(0, position.col)) ?? placement.cells[0] ?? null
    setSelected(found ? { row: found.row, index: found.index } : null)
  }

  const discard = (): void => {
    if (!loaded) return
    setValue(loaded.value)
    setFailure(null)
    setErrors(NO_ERRORS)
  }

  const apply = async (): Promise<void> => {
    if (!target || !loaded || !value || applying || disabled) return
    setErrors(NO_ERRORS)
    setFailure(null)
    if (JSON.stringify(value) === JSON.stringify(loaded.value)) {
      toast.info("No hay cambios que aplicar")
      return
    }
    setApplying(true)
    try {
      const result = await applyTemplateBlockCode(templateId, draft(), { table: target.key }, value, loaded.catalog)
      if (result.table?.changed) onTable(result.table)
      setLoaded({ ...loaded, value })
      toast.success(result.table?.changed ? "Cambio aplicado. Guarde la plantilla para conservarlo" : "No hay cambios que aplicar")
    } catch (reason) {
      if (reason instanceof ApiError && table && current) {
        const placed = placeLayoutErrors(reason.errors, target.key, current.where, table)
        setErrors(placed)
        const first = Object.keys(placed.cells).map((key) => key.split(".").map(Number) as [number, number]).sort((left, right) => left[0] - right[0] || left[1] - right[1])[0]
        if (first) {
          setSelected({ row: first[0], index: first[1] })
          pendingFocus.current = { row: first[0], index: first[1] }
        }
        const placedSome = Object.keys(placed.cells).length || Object.keys(placed.rows).length || placed.rest.length
        setFailure(placedSome ? "La tabla tiene errores y el borrador no cambió" : reason.message)
      } else {
        setFailure("No se pudieron aplicar los cambios")
      }
    } finally {
      setApplying(false)
    }
  }

  if (!target) return null

  const focusSelected = (): void => {
    if (selection) focusCell(selection)
  }
  const editSelected = (): void => {
    const tools = container.current?.querySelector<HTMLElement>("[data-layout-tools]")
    ;(tools?.querySelector<HTMLElement>("[data-layout-primary]") ?? tools?.querySelector<HTMLElement>("select, textarea, input"))?.focus()
  }

  return (
    <form
      ref={container}
      noValidate
      aria-label={`Diseño de ${target.name}`}
      className="flex min-w-0 flex-1 flex-col gap-3"
      data-layout-designer={targetId}
      onSubmit={(event) => {
        event.preventDefault()
        void apply()
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {targets.length > 1 ? (
          <NativeSelect aria-label="Tabla del diseñador" value={targetId ?? ""} onChange={(event) => choose(event.target.value)} data-layout-target>
            {targets.map((item) => (
              <NativeSelectOption key={codeTargetId(item)} value={codeTargetId(item)}>{item.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <span className="text-base font-medium" data-layout-target>{target.name}</span>
        )}
        {tables.length > 1 ? (
          <NativeSelect aria-label="Tabla del diseño" value={String(Math.min(tableIndex, tables.length - 1))} onChange={(event) => {
            setTableIndex(Number(event.target.value))
            setSelected(null)
          }}>
            {tables.map((item, index) => <NativeSelectOption key={item.where} value={String(index)}>{item.label}</NativeSelectOption>)}
          </NativeSelect>
        ) : null}
        {editable ? (
          <>
            <span className="text-base text-muted-foreground">Elija una celda y cámbiela. Pulse «Aplicar»; se guarda con «Guardar».</span>
            <span className="flex-1" />
            <Button type="button" variant="outline" size="sm" disabled={!loaded || applying} onClick={discard} data-layout-discard>
              <Undo2 data-icon="inline-start" aria-hidden="true" />
              Descartar
            </Button>
            <Button type="submit" size="sm" disabled={!loaded || applying || disabled} data-layout-apply>
              {applying ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
              Aplicar
            </Button>
          </>
        ) : null}
      </div>
      {failure ? (
        <Alert variant="destructive" role="alert" data-layout-errors>
          <AlertDescription>
            {failure}
            {errors.rest.length ? (
              <ul className="mt-1 list-disc pl-5 font-mono text-base">
                {errors.rest.map((problem) => <li key={problem}>{problem}</li>)}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {ready && table && current && selection ? (
        <>
          {current.notes.length ? (
            <div className="flex flex-wrap items-center gap-2 text-base text-muted-foreground" data-layout-notes>
              <span>{`${current.notes.join(". ")}. Esto se cambia en «Código».`}</span>
              <Button type="button" variant="ghost" size="sm" onClick={onCode}>
                <Braces data-icon="inline-start" aria-hidden="true" />
                Editar en Código
              </Button>
            </div>
          ) : null}
          <TemplateLayoutGrid
            table={table}
            scope={current.scope}
            catalog={loaded!.catalog}
            variables={choices}
            selected={selection}
            invalid={errors.cells}
            invalidRows={errors.rows}
            onSelect={setSelected}
            onEdit={editSelected}
          />
          <TemplateLayoutCellTools
            table={table}
            selected={selection}
            scope={current.scope}
            catalog={loaded!.catalog}
            variables={choices}
            disabled={disabled}
            cellErrors={errors.cells[cellKey(selection.row, selection.index)] ?? []}
            rowErrors={errors.rows[String(selection.row)] ?? []}
            onChange={changeTable}
            onCode={onCode}
            onBack={focusSelected}
          />
        </>
      ) : list ? (
        <div className="flex flex-col items-start gap-2 text-base text-muted-foreground" data-layout-list>
          <span>{`${list} La cantidad y la ayuda se cambian en «Propiedades».`}</span>
          <Button type="button" variant="outline" size="sm" onClick={onProperties}>
            <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
            Ir a Propiedades
          </Button>
        </div>
      ) : ready ? (
        <div className="flex flex-col items-start gap-2 text-base text-muted-foreground" data-layout-empty>
          <span>Esta tabla no tiene filas y celdas que se puedan armar aquí. Cámbiela en «Código».</span>
          <Button type="button" variant="outline" size="sm" onClick={onCode}>
            <Braces data-icon="inline-start" aria-hidden="true" />
            Editar en Código
          </Button>
        </div>
      ) : failure ? null : (
        <div className="flex max-w-2xl flex-col gap-3" data-layout-loading>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      )}
    </form>
  )
}
