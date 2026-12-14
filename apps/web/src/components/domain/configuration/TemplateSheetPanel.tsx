"use client"

import { CircleAlert, CircleCheck, Merge, Repeat2, Sigma, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { cellKeysOf, noticeKey, questionKeyOf, reviewSheet, tableStateOf, type SheetInventory, type SheetSelection, type TableState } from "@/components/domain/configuration/sheetReview"
import { QUESTION_TYPES } from "@/components/domain/configuration/templateFormModel"
import type { WordField } from "@/components/domain/configuration/templateWordFields"
import { cn } from "@/lib/utils"

type TemplateSheetPanelProps = {
  fields: WordField[]
  inventory: SheetInventory | null
  selection: SheetSelection | null
  disabled?: boolean
  onGo: (key: string) => void
  onRedraw: (question: string) => void
  onClose: () => void
}

const LISTED = 8

const KIND_TEXT = {
  repite: "Se repite: una fila por cada una que escriba el docente",
  suma: "Se calcula sola: suma lo que escribió el docente",
  numero: "Número de fila: 1, 2, 3…",
} as const

const typeLabel = (type: string | undefined): string => QUESTION_TYPES.find(({ id }) => id === type)?.label ?? ""

const cellNameOf = (table: WordField | undefined, key: string): string => {
  const pieces = (table?.tabla?.celdas ?? []).flatMap(({ renglones }) => renglones.flat())
  const found = pieces.find((piece) => "clave" in piece && `formulario:${piece.clave}` === key)
  return found !== undefined && "nombre" in found ? found.nombre : ""
}

function SelectedField({ selection, fields }: { selection: SheetSelection | null; fields: WordField[] }) {
  const key = selection?.clave ?? ""
  if (key === "") return <p className="text-muted-foreground">Pulse un campo de la hoja para ver de dónde viene.</p>
  if (noticeKey(key)) return <p>Aviso del editor. Ayuda a leer la hoja y no se guarda en el documento.</p>
  const base = questionKeyOf(key, fields)
  const field = fields.find(({ clave }) => clave === (base ?? key))
  if (key.startsWith("sistema:")) {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-medium">{field?.nombre ?? key}</p>
        <p className="text-muted-foreground">Dato del sistema: se llena solo con la información de la malla, el paralelo y el docente.</p>
      </div>
    )
  }
  if (field === undefined) return <p>Este campo ya no existe en el formulario. Bórrelo de la hoja.</p>
  const cell = key.includes("/") ? cellNameOf(field, key) || key.slice(key.indexOf("/") + 1) : ""
  const kind = field.tipos?.[key.slice("formulario:".length)]
  const mark = key.includes("=") ? key.slice(key.indexOf("=") + 1) : ""
  return (
    <div className="flex flex-col gap-1">
      <p className="font-medium">{cell ? `${field.nombre}: ${cell}` : field.nombre}</p>
      <p className="text-muted-foreground">
        {mark ? `Marca «X» cuando el docente elige «${mark}».` : kind ? KIND_TEXT[kind] : "Lo escribe el docente en el formulario."}
      </p>
      <p className="text-muted-foreground">
        {field.seccion ? `Sección «${field.seccion}»` : null}
        {field.tipo ? ` · ${typeLabel(field.tipo)}` : null}
      </p>
      {field.condicion ? <p className="text-muted-foreground">Solo se muestra: {field.condicion.charAt(0).toLocaleLowerCase("es") + field.condicion.slice(1)}.</p> : null}
    </div>
  )
}

function TableCard({ field, state, disabled, onRedraw, onGo }: { field: WordField; state: TableState | null; disabled: boolean; onRedraw: (question: string) => void; onGo: (key: string) => void }) {
  const [asking, setAsking] = useState(false)
  const traits = field.rasgos
  return (
    <section aria-label={`Tabla ${field.nombre}`} className="flex flex-col gap-2 rounded-md border p-3" data-sheet-table>
      <h3 className="font-medium">Tabla «{field.nombre}»</h3>
      <ul className="flex flex-col gap-1.5 text-muted-foreground">
        {traits?.repiten.length ? (
          <li className="flex gap-2">
            <Repeat2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>Se repiten por cada fila: {traits.repiten.join(", ")}</span>
          </li>
        ) : null}
        {traits?.suman ? (
          <li className="flex gap-2">
            <Sigma className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{traits.suman === 1 ? "1 celda se calcula sola" : `${traits.suman} celdas se calculan solas`}</span>
          </li>
        ) : null}
        {traits?.unibles.length ? (
          <li className="flex gap-2">
            <Merge className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>El docente puede unir: {traits.unibles.join(", ")}</span>
          </li>
        ) : null}
        {!traits?.repiten.length && !traits?.suman && !traits?.unibles.length ? <li>Sin filas que se repitan ni celdas calculadas.</li> : null}
      </ul>
      {state === null ? (
        <p className="flex items-center gap-2 text-success-text">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          Coincide con el formulario
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="flex items-start gap-2 text-destructive-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              No coincide con el formulario
              {state.missing.length ? `: faltan ${state.missing.length} celdas` : ""}
              {state.extra.length ? `${state.missing.length ? " y" : ":"} sobran ${state.extra.length}` : ""}
            </span>
          </p>
          {state.missing.length ? (
            <div data-sheet-missing-cells>
              <p className="font-medium">Faltan en la hoja</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {state.missing.slice(0, LISTED).map((key) => (
                  <li key={key}>{cellNameOf(field, key) || key.slice(key.indexOf("/") + 1)}</li>
                ))}
                {state.missing.length > LISTED ? <li>y {state.missing.length - LISTED} más</li> : null}
              </ul>
            </div>
          ) : null}
          {state.extra.length ? (
            <div data-sheet-extra-cells>
              <p className="font-medium">Sobran en la hoja</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {state.extra.slice(0, LISTED).map((key) => (
                  <li key={key}>
                    <Button type="button" variant="ghost" size="sm" className="h-auto px-1 py-0.5 text-left font-normal whitespace-normal" onClick={() => onGo(key)}>
                      {key.slice(key.indexOf("/") + 1)}
                    </Button>
                  </li>
                ))}
                {state.extra.length > LISTED ? <li>y {state.extra.length - LISTED} más</li> : null}
              </ul>
            </div>
          ) : null}
          <p className="text-muted-foreground">Puede arreglarlo a mano: ponga lo que falta con «{"{{"}» y borre lo que sobra. «Redibujar» lo hace todo, pero pierde los colores.</p>
          {asking ? (
            <div className="flex flex-col gap-2">
              <p>Se vuelve a dibujar la tabla y se pierden sus colores y anchos. Puede deshacerlo con Ctrl+Z.</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setAsking(false)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setAsking(false)
                    onRedraw(field.clave)
                  }}
                >
                  Redibujar
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={disabled} data-sheet-redraw onClick={() => setAsking(true)}>
              Redibujar desde el formulario
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

export function TemplateSheetPanel({ fields, inventory, selection, disabled = false, onGo, onRedraw, onClose }: TemplateSheetPanelProps) {
  const review = useMemo(() => (inventory === null ? null : reviewSheet(fields, inventory)), [fields, inventory])
  const chosen = questionKeyOf(selection?.clave ?? "", fields)
  const table = tableStateOf(selection, review, fields)
  const listed = useRef<HTMLUListElement>(null)
  const sections = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof review>["questions"]>()
    for (const state of review?.questions ?? []) groups.set(state.field.seccion ?? "", [...(groups.get(state.field.seccion ?? "") ?? []), state])
    return [...groups]
  }, [review])

  useEffect(() => {
    if (chosen === null) return
    listed.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" })
  }, [chosen])

  const problems = review === null ? 0 : review.missing.length + review.orphans.length + review.stale.length
  return (
    <aside aria-label="Estructura del documento" className="flex h-full w-80 shrink-0 flex-col border-l bg-card text-sm text-card-foreground" data-sheet-panel>
      <header className="flex shrink-0 items-center gap-2 border-b px-4 py-3">
        <h2 className="flex-auto font-semibold">Estructura</h2>
        <IconTooltip label="Cerrar">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </IconTooltip>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <section aria-label="Campo seleccionado" className="flex flex-col gap-2" data-sheet-selected>
          <h3 className="font-semibold">Campo seleccionado</h3>
          <SelectedField selection={selection} fields={fields} />
        </section>
        {table ? <TableCard key={table.field.clave} field={table.field} state={table.state} disabled={disabled} onRedraw={onRedraw} onGo={onGo} /> : null}
        <section aria-label="Revisión" className="flex flex-col gap-2" data-sheet-review>
          <h3 className="font-semibold">Revisión</h3>
          {review === null ? (
            <p className="text-muted-foreground">Revisando el documento…</p>
          ) : problems === 0 ? (
            <p className="flex items-center gap-2 text-success-text">
              <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              Todo coincide con el formulario
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {review.missing.length ? (
                <div data-sheet-missing>
                  <p className="font-medium">Sin poner en el documento ({review.missing.length})</p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                    {review.missing.map(({ field }) => (
                      <li key={field.clave}>{field.nombre}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {review.stale.length ? (
                <div data-sheet-stale>
                  <p className="font-medium">Tablas que no coinciden ({review.stale.length})</p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                    {review.stale.map(({ field, missing, extra }) => (
                      <li key={field.clave}>
                        {field.nombre}: {missing.length ? `faltan ${missing.length}` : ""}
                        {missing.length && extra.length ? ", " : ""}
                        {extra.length ? `sobran ${extra.length}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {review.orphans.length ? (
                <div data-sheet-orphans>
                  <p className="font-medium">Campos que ya no existen en el formulario ({review.orphans.length})</p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {review.orphans.map((key) => (
                      <li key={key}>
                        <Button type="button" variant="ghost" size="sm" className="h-auto w-full justify-start px-2 py-1 text-left font-normal whitespace-normal" onClick={() => onGo(key)}>
                          {key.slice("formulario:".length)}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>
        <section aria-label="Preguntas del formulario" className="flex flex-col gap-2" data-sheet-questions>
          <h3 className="font-semibold">Preguntas</h3>
          {sections.map(([section, states]) => (
            <div key={section} className="flex flex-col gap-1">
              <p className="px-2 text-xs text-muted-foreground">{section}</p>
              <ul ref={listed} className="flex flex-col">
                {states.map(({ field, placed, keys }) => {
                  const current = chosen === field.clave
                  const target = keys.find((key) => key === field.clave) ?? keys[0] ?? (placed ? field.clave : undefined)
                  return (
                    <li key={field.clave}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={cn("h-auto w-full justify-start gap-2 px-2 py-1.5 text-left font-normal whitespace-normal", current && "bg-accent text-accent-foreground")}
                        aria-current={current ? "true" : undefined}
                        disabled={target === undefined}
                        data-question={field.clave}
                        onClick={() => target !== undefined && onGo(target)}
                      >
                        {placed ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive-text" aria-hidden="true" />}
                        <span className="min-w-0 flex-1">{field.nombre}</span>
                        <span className="sr-only">{placed ? "Puesta en el documento" : "Falta en el documento"}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </aside>
  )
}

export { cellKeysOf }
