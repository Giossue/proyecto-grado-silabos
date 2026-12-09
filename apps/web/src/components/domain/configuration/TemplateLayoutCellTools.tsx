"use client"

import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Braces,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Merge,
  Plus,
  SquareSplitHorizontal,
  TableCellsMerge,
  Trash2,
} from "lucide-react"
import { useId, type ComponentType, type KeyboardEvent, type ReactNode } from "react"
import { FixedQuestionEditor, NEW_QUESTION, newQuestion, QuestionPicker } from "@/components/domain/configuration/TemplateFixedTableQuestions"
import type { CellSelection } from "@/components/domain/configuration/TemplateLayoutGrid"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { newKey } from "@/lib/templateSchema"
import type { FixedQuestion } from "@silabos/shared/schemas/template"
import {
  canMergeDown,
  canMergeRight,
  canMoveColumn,
  canMoveRow,
  cellKind,
  cellsOf,
  colorNames,
  counterNames,
  EDITABLE_KINDS,
  editableKind,
  insertColumn,
  insertRow,
  kindContent,
  mergeDown,
  mergeRight,
  moveColumn,
  moveRow,
  placeCells,
  READONLY_KINDS,
  removeColumn,
  removeRow,
  rowsOf,
  scopeChoices,
  scopeIn,
  setWidths,
  splitCell,
  styleNames,
  updateCell,
  updateRow,
  withCellProperty,
  withContent,
  type CellKind,
  type Choice,
  type LayoutCell,
  type LayoutTable,
  type Scope,
  type StyleCatalog,
} from "@/lib/templateLayout"

export type GridPosition = { row: number; col: number }

type TemplateLayoutCellToolsProps = {
  table: LayoutTable
  selected: CellSelection
  scope: Scope
  catalog: StyleCatalog
  variables: Choice[]
  disabled: boolean
  cellErrors: string[]
  rowErrors: string[]
  onChange: (table: LayoutTable, position: GridPosition) => void
  onCode: () => void
  onBack: () => void
  fixed?: boolean
  questions?: FixedQuestion[]
  questionErrors?: Record<string, string[]>
  onQuestions?: (questions: FixedQuestion[]) => void
}

const NONE = ""
const ORIENTATIONS: Choice[] = [{ value: "vertical", label: "Vertical (de abajo hacia arriba)" }]
const ALIGNMENTS: Choice[] = [
  { value: "izquierda", label: "Izquierda" },
  { value: "centro", label: "Centro" },
  { value: "derecha", label: "Derecha" },
  { value: "justificado", label: "Justificado" },
]
const MISSING = "no está en los datos"
const FIXED_KINDS: Array<{ kind: CellKind; label: string }> = [
  { kind: "texto", label: "Texto" },
  { kind: "vacia", label: "Vacía" },
  { kind: "variable", label: "Dato del sistema" },
  { kind: "contenido", label: "Texto con datos" },
]
const ANSWER_KINDS: Array<{ kind: CellKind; label: string }> = [
  { kind: "campo", label: "Respuesta del docente" },
  { kind: "opcion", label: "Marca de una opción" },
]
const PART_KINDS: Choice[] = [
  { value: "texto", label: "Texto" },
  { value: "variable", label: "Dato del sistema" },
  { value: "campo", label: "Respuesta del docente" },
]

const pieceKind = (piece: LayoutCell): string => (typeof piece.variable === "string" ? "variable" : typeof piece.campo === "string" ? "campo" : "texto")

const fixedKinds = (choices: ReturnType<typeof scopeChoices>): Array<{ kind: CellKind; label: string }> => [
  ...FIXED_KINDS,
  ...ANSWER_KINDS.filter((item) => (item.kind === "campo" ? choices.values.length > 0 : choices.choices.length > 0)),
]

function FixedParts({ cell, variables, answers, disabled, onChange }: { cell: LayoutCell; variables: Choice[]; answers: Choice[]; disabled: boolean; onChange: (cell: LayoutCell) => void }) {
  const id = useId()
  const pieces = (Array.isArray(cell.contenido) ? cell.contenido : []).filter((piece): piece is LayoutCell => typeof piece === "object" && piece !== null && !Array.isArray(piece))
  const kinds = answers.length || pieces.some((piece) => pieceKind(piece) === "campo") ? PART_KINDS : PART_KINDS.slice(0, 2)
  const set = (next: LayoutCell[]): void => onChange(withCellProperty(cell, "contenido", next))
  const change = (index: number, piece: LayoutCell): void => set(pieces.map((item, at) => (at === index ? piece : item)))
  const fresh = (kind: string): LayoutCell => (kind === "variable" ? { variable: variables[0]?.value ?? "" } : kind === "campo" ? { campo: answers[0]?.value ?? "" } : { texto: "" })
  return (
    <FieldSet className="gap-3" data-cell-parts>
      <FieldLegend variant="label">Partes de la celda</FieldLegend>
      <FieldDescription>Se imprimen una tras otra, en este orden. Deje un espacio al final del texto si lo necesita.</FieldDescription>
      {pieces.map((piece, index) => {
        const kind = pieceKind(piece)
        return (
          <div key={index} className="flex flex-wrap items-end gap-2" data-cell-part={index}>
            <div className="w-48">
              <Select label={`Parte ${index + 1}`} value={kind} choices={kinds} disabled={disabled} onChange={(value) => change(index, fresh(value))} />
            </div>
            <div className="min-w-48 flex-1">
              {kind === "texto" ? (
                <Field>
                  <FieldLabel htmlFor={`${id}-${index}`}>Texto</FieldLabel>
                  <Input id={`${id}-${index}`} value={typeof piece.texto === "string" ? piece.texto : ""} maxLength={1000} disabled={disabled} onChange={(event) => change(index, { texto: event.target.value })} />
                </Field>
              ) : kind === "variable" ? (
                <Select label="Dato del sistema" value={piece.variable} choices={variables} disabled={disabled} onChange={(value) => change(index, { variable: value })} />
              ) : (
                <Select label="Pregunta" value={piece.campo} choices={answers} disabled={disabled} onChange={(value) => change(index, { campo: value })} />
              )}
            </div>
            <Button type="button" variant="ghost" size="sm" disabled={disabled || pieces.length <= 1} onClick={() => set(pieces.filter((_, at) => at !== index))}>
              <Trash2 data-icon="inline-start" aria-hidden />
              Quitar parte
            </Button>
          </div>
        )
      })}
      <div>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => set([...pieces, { texto: "" }])}>
          <Plus data-icon="inline-start" aria-hidden />
          Agregar parte
        </Button>
      </div>
    </FieldSet>
  )
}
const BOLD_CHOICES: Choice[] = [
  { value: "si", label: "Negrita" },
  { value: "no", label: "Sin negrita" },
]
const DEFAULT_COLORS = { fondo: "#4F81BD", color_texto_celda: "#FFFFFF" }

function ColorChoice({ label, name, cell, disabled, onChange }: { label: string; name: "fondo" | "color_texto_celda"; cell: LayoutCell; disabled: boolean; onChange: (value: string | undefined) => void }) {
  const id = useId()
  const value = typeof cell[name] === "string" ? (cell[name] as string) : null
  return (
    <Field orientation="horizontal" className="w-fit gap-2">
      <Switch id={id} checked={value !== null} disabled={disabled} data-cell-color-switch={name} onCheckedChange={(on) => onChange(on ? DEFAULT_COLORS[name] : undefined)} />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {value !== null ? (
        <Input type="color" className="h-8 w-12 p-1" aria-label={label} value={value} disabled={disabled} data-cell-color={name} onChange={(event) => onChange(event.target.value.toUpperCase())} />
      ) : null}
    </Field>
  )
}

function FixedCellStyle({ cell, disabled, onChange }: { cell: LayoutCell; disabled: boolean; onChange: (name: string, value: unknown) => void }) {
  const id = useId()
  const bold = cell.negrita_celda === true ? "si" : cell.negrita_celda === false ? "no" : NONE
  const size = typeof cell["tamaño_texto"] === "number" ? String(cell["tamaño_texto"]) : ""
  return (
    <>
      <Field orientation="horizontal" className="w-fit gap-2">
        <Switch id={`${id}-header`} checked={cell.es_encabezado === true} disabled={disabled} data-cell-header onCheckedChange={(on) => onChange("es_encabezado", on ? true : undefined)} />
        <FieldLabel htmlFor={`${id}-header`}>Celda de encabezado</FieldLabel>
      </Field>
      <div className="flex flex-wrap gap-4">
        <ColorChoice label="Color de fondo" name="fondo" cell={cell} disabled={disabled} onChange={(value) => onChange("fondo", value)} />
        <ColorChoice label="Color de letra" name="color_texto_celda" cell={cell} disabled={disabled} onChange={(value) => onChange("color_texto_celda", value)} />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-44">
          <Select label="Negrita" value={bold} choices={BOLD_CHOICES} empty="Normal" disabled={disabled} onChange={(value) => onChange("negrita_celda", value === NONE ? undefined : value === "si")} />
        </div>
        <Field className="w-36">
          <FieldLabel htmlFor={`${id}-size`}>Tamaño de letra</FieldLabel>
          <Input
            id={`${id}-size`}
            type="number"
            inputMode="decimal"
            min={6}
            max={72}
            step={0.5}
            placeholder="El del documento"
            value={size}
            disabled={disabled}
            data-cell-size
            onChange={(event) => onChange("tamaño_texto", event.target.value === "" ? undefined : Number(event.target.value))}
          />
        </Field>
      </div>
    </>
  )
}

function Select({ label, value, choices, empty, disabled, primary, onChange }: { label: string; value: unknown; choices: Choice[]; empty?: string; disabled: boolean; primary?: boolean; onChange: (value: string) => void }) {
  const id = useId()
  const current = typeof value === "string" ? value : NONE
  const known = current === NONE || choices.some((choice) => choice.value === current)
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} value={current} disabled={disabled} onChange={(event) => onChange(event.target.value)} {...(primary ? { "data-layout-primary": "" } : {})}>
        {empty !== undefined ? <NativeSelectOption value={NONE}>{empty}</NativeSelectOption> : null}
        {!known ? <NativeSelectOption value={current}>{`${current} (${MISSING})`}</NativeSelectOption> : null}
        {empty === undefined && !choices.length && known ? <NativeSelectOption value={NONE} disabled>No hay opciones aquí</NativeSelectOption> : null}
        {choices.map((choice) => <NativeSelectOption key={choice.value} value={choice.value}>{choice.label}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
  )
}

function Action({ icon: Icon, label, disabled, onClick }: { icon: ComponentType<{ "aria-hidden"?: boolean; "data-icon"?: string }>; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}>
      <Icon data-icon="inline-start" aria-hidden />
      {label}
    </Button>
  )
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label">{legend}</FieldLegend>
      {children}
    </FieldSet>
  )
}

export function TemplateLayoutCellTools({ table, selected, scope, catalog, variables, disabled, cellErrors, rowErrors, onChange, onCode, onBack, fixed = false, questions, questionErrors = {}, onQuestions }: TemplateLayoutCellToolsProps) {
  const textId = useId()
  const rows = rowsOf(table)
  const row = rows[selected.row]
  const cell = cellsOf(row)[selected.index]
  const placed = placeCells(rows).cells.find((item) => item.row === selected.row && item.index === selected.index)
  if (!row || !cell || !placed) return null

  const rowScope = typeof row.repetir_por === "string" ? scopeIn(scope, row.repetir_por) : scope
  const choices = scopeChoices(rowScope)
  const counters = counterNames(table)
  const kind = cellKind(cell)
  const here = { row: placed.row, col: placed.col }
  const setCell = (next: LayoutCell): void => onChange(updateCell(table, selected.row, selected.index, next), here)
  const setParameter = (name: string, value: unknown): void => setCell(withCellProperty(cell, name, value === NONE ? undefined : value))
  const asks = fixed && questions !== undefined && onQuestions !== undefined
  const pickQuestion = (key: string, choice: boolean): void => {
    if (!asks) return
    if (key === NEW_QUESTION) {
      const made = newQuestion(questions.map((item) => item.key), choice)
      onQuestions([...questions, made])
      setCell(choice ? withCellProperty(withCellProperty(cell, "campo", made.key), "opcion", made.options?.[0]?.value ?? "") : withCellProperty(cell, "campo", made.key))
      return
    }
    const found = questions.find((item) => item.key === key)
    setCell(choice ? withCellProperty(withCellProperty(cell, "campo", key), "opcion", found?.options?.[0]?.value ?? "") : withCellProperty(cell, "campo", key))
  }
  const setKind = (next: CellKind): void => {
    if (asks && (next === "campo" || next === "opcion")) {
      const choice = next === "opcion"
      const reuse = questions.find((item) => !choice || item.type === "choice")
      const made = reuse ?? newQuestion(questions.map((item) => item.key), choice)
      if (!reuse) onQuestions([...questions, made])
      const content = choice ? { campo: made.key, opcion: made.options?.[0]?.value ?? "" } : { campo: made.key }
      setCell(withContent(cell, content))
      return
    }
    setCell(withContent(cell, kindContent(next, cell, choices, counters, variables)))
  }
  const option = choices.choices.find((choice) => choice.value === cell.campo)
  const counterChoices = [...counters.map((name) => ({ value: name, label: name })), ...(counters.length ? [] : [{ value: "contador_1", label: "contador_1" }]), { value: newKey(counters.length ? counters : ["contador_1"], "contador"), label: "Nuevo contador" }]
  const widths = Array.isArray(cell.anchos) && cell.anchos.length === placed.colSpan ? (cell.anchos as unknown[]) : []
  const columns = placeCells(rows).columns

  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "Escape" || event.defaultPrevented) return
    event.preventDefault()
    onBack()
  }

  const parameters = (() => {
    switch (kind) {
      case "texto":
        return (
          <Field>
            <FieldLabel htmlFor={textId}>Texto de la celda</FieldLabel>
            <Textarea id={textId} rows={2} className="min-h-0" value={typeof cell.texto === "string" ? cell.texto : ""} disabled={disabled} onChange={(event) => setCell(withCellProperty(cell, "texto", event.target.value))} data-layout-primary="" />
          </Field>
        )
      case "campo":
        if (asks)
          return (
            <>
              <QuestionPicker value={String(cell.campo ?? "")} questions={questions} choiceOnly={false} disabled={disabled} primary onPick={(key) => pickQuestion(key, false)} />
              <FixedQuestionEditor questionKey={String(cell.campo ?? "")} questions={questions} errors={questionErrors} choiceOnly={false} disabled={disabled} onChange={onQuestions} />
            </>
          )
        return <Select label={fixed ? "Pregunta" : "Campo"} value={cell.campo} choices={choices.values} disabled={disabled} primary onChange={(value) => setParameter("campo", value)} />
      case "opcion":
        if (asks) {
          const asked = questions.find((item) => item.key === cell.campo)
          return (
            <>
              <QuestionPicker value={String(cell.campo ?? "")} questions={questions} choiceOnly disabled={disabled} primary onPick={(key) => pickQuestion(key, true)} />
              <Select label="Opción" value={cell.opcion} choices={(asked?.options ?? []).map((item) => ({ value: item.value ?? "", label: item.label }))} disabled={disabled} onChange={(value) => setParameter("opcion", value)} />
              <FieldDescription>Se imprime una X si el docente elige esta opción.</FieldDescription>
              <FixedQuestionEditor questionKey={String(cell.campo ?? "")} questions={questions} errors={questionErrors} choiceOnly disabled={disabled} onChange={onQuestions} />
            </>
          )
        }
        return (
          <>
            <Select label={fixed ? "Pregunta" : "Campo"} value={cell.campo} choices={choices.choices} disabled={disabled} primary onChange={(value) => setCell(withCellProperty(withCellProperty(cell, "campo", value), "opcion", choices.choices.find((choice) => choice.value === value)?.options[0]?.value ?? ""))} />
            <Select label="Opción" value={cell.opcion} choices={option?.options ?? []} disabled={disabled} onChange={(value) => setParameter("opcion", value)} />
            {fixed ? (
              <FieldDescription>Se imprime una X si el docente elige esta opción.</FieldDescription>
            ) : (
              <Field>
                <FieldLabel htmlFor={`${textId}-marca`}>Marca</FieldLabel>
                <Input id={`${textId}-marca`} className="w-24" maxLength={40} placeholder="X" value={typeof cell.marca === "string" ? cell.marca : ""} disabled={disabled} onChange={(event) => setParameter("marca", event.target.value)} />
                <FieldDescription>Se imprime si el docente elige esta opción. Sin marca, una X.</FieldDescription>
              </Field>
            )}
          </>
        )
      case "contador":
        return <Select label="Contador" value={cell.contador} choices={counterChoices} disabled={disabled} primary onChange={(value) => setParameter("contador", value)} />
      case "suma":
        return <Select label="Suma" value={cell.suma} choices={choices.sums} disabled={disabled} primary onChange={(value) => setParameter("suma", value)} />
      case "conteo":
        return <Select label="Lista que se cuenta" value={cell.conteo} choices={choices.lists} disabled={disabled} primary onChange={(value) => setParameter("conteo", value)} />
      case "variable":
        return <Select label={fixed ? "Dato del sistema" : "Variable"} value={cell.variable} choices={variables} disabled={disabled} primary onChange={(value) => setParameter("variable", value)} />
      case "contenido":
        if (fixed) return <FixedParts cell={cell} variables={variables} answers={choices.values} disabled={disabled} onChange={setCell} />
        return (
          <div className="flex flex-col items-start gap-2">
            <FieldDescription>Esta celda junta texto y datos. Se cambia en «Código».</FieldDescription>
            <Button type="button" variant="outline" size="sm" onClick={onCode}>
              <Braces data-icon="inline-start" aria-hidden="true" />
              Editar en Código
            </Button>
          </div>
        )
      case "otro":
        return (
          <div className="flex flex-col items-start gap-2">
            <FieldDescription>Esta celda tiene un contenido que se cambia en «Código».</FieldDescription>
            <Button type="button" variant="outline" size="sm" onClick={onCode}>
              <Braces data-icon="inline-start" aria-hidden="true" />
              Editar en Código
            </Button>
          </div>
        )
      default:
        return null
    }
  })()

  return (
    <div className="flex max-w-2xl flex-col gap-6" onKeyDown={keyDown} data-layout-tools>
      <Group legend={`Celda de la fila ${placed.row + 1}, columna ${placed.col + 1}`}>
        {cellErrors.length ? <FieldError errors={cellErrors} data-cell-errors /> : null}
        <Select
          label="Tipo de celda"
          value={kind}
          choices={fixed ? (asks ? [...FIXED_KINDS, ...ANSWER_KINDS] : fixedKinds(choices)).map((item) => ({ value: item.kind, label: item.label })) : editableKind(kind) ? EDITABLE_KINDS.map((item) => ({ value: item.kind, label: item.label })) : [{ value: kind, label: READONLY_KINDS[kind]! }, ...EDITABLE_KINDS.map((item) => ({ value: item.kind, label: item.label }))]}
          disabled={disabled}
          primary={kind === "vacia" || kind === "numeracion"}
          onChange={(value) => setKind(value as CellKind)}
        />
        {parameters}
        {fixed ? (
          <FixedCellStyle cell={cell} disabled={disabled} onChange={(name, value) => setCell(withCellProperty(cell, name, value))} />
        ) : (
          <Select label="Estilo" value={cell.estilo} choices={styleNames(catalog).map((name) => ({ value: name, label: name }))} empty="Sin estilo" disabled={disabled} onChange={(value) => setParameter("estilo", value)} />
        )}
        <Select label="Alineación" value={cell.alineacion} choices={ALIGNMENTS} empty={fixed ? "Normal" : "La del estilo"} disabled={disabled} onChange={(value) => setParameter("alineacion", value)} />
        {fixed ? null : <Select label="Orientación del texto" value={cell.orientacion_texto} choices={ORIENTATIONS} empty="Horizontal" disabled={disabled} onChange={(value) => setParameter("orientacion_texto", value)} />}
        {placed.colSpan > 1 || fixed ? (
          <FieldSet className="gap-2">
            <FieldLegend variant="label">{placed.colSpan > 1 ? "Ancho de las columnas" : "Ancho de la columna"}</FieldLegend>
            <FieldDescription>En puntos. Si los deja todos vacíos, la tabla reparte el ancho.</FieldDescription>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: placed.colSpan }, (_, across) => (
                <Field key={across} className="w-28">
                  <FieldLabel htmlFor={`${textId}-ancho-${across}`}>{`Columna ${placed.col + across + 1}`}</FieldLabel>
                  <Input
                    id={`${textId}-ancho-${across}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={1200}
                    step={1}
                    value={typeof widths[across] === "number" ? String(widths[across]) : ""}
                    disabled={disabled}
                    onChange={(event) => {
                      const next = Array.from({ length: placed.colSpan }, (_, item): number | null => (typeof widths[item] === "number" ? (widths[item] as number) : null))
                      next[across] = event.target.value === "" ? null : Number(event.target.value)
                      setCell(setWidths(cell, next))
                    }}
                  />
                </Field>
              ))}
            </div>
          </FieldSet>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Action icon={TableCellsMerge} label="Combinar a la derecha" disabled={disabled || !canMergeRight(table, selected.row, selected.index)} onClick={() => onChange(mergeRight(table, selected.row, selected.index), here)} />
          <Action icon={Merge} label="Combinar abajo" disabled={disabled || !canMergeDown(table, selected.row, selected.index)} onClick={() => onChange(mergeDown(table, selected.row, selected.index), here)} />
          <Action icon={SquareSplitHorizontal} label="Separar celdas" disabled={disabled || (placed.colSpan === 1 && placed.rowSpan === 1)} onClick={() => onChange(splitCell(table, selected.row, selected.index), here)} />
        </div>
      </Group>

      <Group legend={`Fila ${placed.row + 1}`}>
        {rowErrors.length ? <FieldError errors={rowErrors} data-row-errors /> : null}
        {fixed ? null : (
          <>
            <Select
              label="Se repite por"
              value={row.repetir_por}
              choices={scopeChoices(scope).lists}
              empty="No se repite"
              disabled={disabled}
              onChange={(value) => onChange(updateRow(table, selected.row, (item) => (value === NONE ? withCellProperty(withCellProperty(withCellProperty(item, "repetir_por", undefined), "alias", undefined), "repeticiones_minimas", undefined) : withCellProperty(item, "repetir_por", value))), here)}
            />
            <Select label="Color alterno" value={row.color_alterno} choices={colorNames(catalog).map((name) => ({ value: name, label: name }))} empty="Sin color alterno" disabled={disabled} onChange={(value) => onChange(updateRow(table, selected.row, (item) => withCellProperty(item, "color_alterno", value === NONE ? undefined : value)), here)} />
            {row.visible_si !== undefined || row.alias !== undefined ? (
              <div className="flex flex-col items-start gap-2">
                <FieldDescription>Esta fila tiene otras reglas (condición o alias) que se cambian en «Código».</FieldDescription>
                <Button type="button" variant="outline" size="sm" onClick={onCode}>
                  <Braces data-icon="inline-start" aria-hidden="true" />
                  Editar en Código
                </Button>
              </div>
            ) : null}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Action icon={ArrowUpToLine} label="Fila arriba" disabled={disabled} onClick={() => onChange(insertRow(table, placed.row, placed.row), { row: placed.row + 1, col: placed.col })} />
          <Action icon={ArrowDownToLine} label="Fila abajo" disabled={disabled} onClick={() => onChange(insertRow(table, placed.row + placed.rowSpan, placed.row), here)} />
          <Action icon={ChevronUp} label="Subir fila" disabled={disabled || !canMoveRow(table, placed.row, -1)} onClick={() => onChange(moveRow(table, placed.row, -1), { row: placed.row - 1, col: placed.col })} />
          <Action icon={ChevronDown} label="Bajar fila" disabled={disabled || !canMoveRow(table, placed.row, 1)} onClick={() => onChange(moveRow(table, placed.row, 1), { row: placed.row + 1, col: placed.col })} />
          <Action icon={Trash2} label="Quitar fila" disabled={disabled || rows.length <= 1} onClick={() => onChange(removeRow(table, placed.row), { row: Math.min(placed.row, rows.length - 2), col: placed.col })} />
        </div>
      </Group>

      <Group legend={`Columna ${placed.col + 1}`}>
        <div className="flex flex-wrap gap-2">
          <Action icon={ArrowLeftToLine} label="Columna a la izquierda" disabled={disabled} onClick={() => onChange(insertColumn(table, placed.col), { row: placed.row, col: placed.col + 1 })} />
          <Action icon={ArrowRightToLine} label="Columna a la derecha" disabled={disabled} onClick={() => onChange(insertColumn(table, placed.col + placed.colSpan), here)} />
          <Action icon={ChevronLeft} label="Mover columna a la izquierda" disabled={disabled || !canMoveColumn(table, placed.col, -1)} onClick={() => onChange(moveColumn(table, placed.col, -1), { row: placed.row, col: placed.col - 1 })} />
          <Action icon={ChevronRight} label="Mover columna a la derecha" disabled={disabled || !canMoveColumn(table, placed.col, 1)} onClick={() => onChange(moveColumn(table, placed.col, 1), { row: placed.row, col: placed.col + 1 })} />
          <Action icon={Trash2} label="Quitar columna" disabled={disabled || columns <= 1} onClick={() => onChange(removeColumn(table, placed.col), { row: placed.row, col: Math.min(placed.col, columns - 2) })} />
        </div>
      </Group>
    </div>
  )
}
