"use client"

import { useMemo, useState } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import type { ScheduledSubjects, TeacherAssignments } from "@/api/career-academics"
import { EmptyState } from "@/components/domain/EmptyState"
import { MallaToolbar, mallaLabel, openMallas } from "@/components/domain/academic/curriculum/MallaToolbar"
import { ParallelBulkActions } from "@/components/domain/academic/ParallelBulkActions"
import { ParallelCreationDialog } from "@/components/domain/academic/ParallelCreationDialog"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import type { CheckState } from "@/composables/useSelection"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { shiftLabel } from "@/lib/parallelShifts"
import { activateRow, clickableRowClass, rowButtonClass } from "@/lib/rowActivation"
import { cn } from "@/lib/utils"
import type { Malla } from "@/types/academic"

// `malla_name` comes with each subject since careers can have several mallas (S8).
type ScheduledRow = ScheduledSubjects["scheduledSubjects"][number] & { malla_name?: string | null }

type ScheduledSubjectsTabProps = {
  data: ScheduledSubjects
  mallas: Malla[]
  assignments: TeacherAssignments["teacherAssignments"]
  teacherUsers: TeacherAssignments["options"]["teacherUsers"]
  onChanged: (message: string) => void
  onFailed: (message: string) => void
}

const cycleKey = (item: ScheduledRow): string => (item.subject_cycle === null ? "none" : String(item.subject_cycle))
const shiftKey = (shift: string | null | undefined): string => shift ?? "none"
const searchable = (item: ScheduledRow) => [item.subject_name]
const filters: Record<string, ClientFilterDefinition<ScheduledRow>> = {
  ciclo: { matches: (item, value) => cycleKey(item) === value },
  paralelo: { matches: (item, value) => item.parallels.some((parallel) => parallel.code === value) },
  jornada: { matches: (item, value) => item.parallels.some((parallel) => shiftKey(parallel.shift) === value) },
}
const sortColumns = {
  subject: { label: "Materia", value: (item: ScheduledRow) => item.subject_name },
  malla: { label: "Malla", value: (item: ScheduledRow) => item.malla_name },
  cycle: { label: "Ciclo", type: "number", value: (item: ScheduledRow) => item.subject_cycle },
} satisfies SortColumns<ScheduledRow>
const withoutMalla = Object.fromEntries(Object.entries(sortColumns).filter(([key]) => key !== "malla")) as typeof sortColumns
const canPlan = (item: ScheduledRow): boolean => item.editable
const selectableParallels = (item: ScheduledRow) => item.parallels.filter((parallel) => parallel.editable !== false)

export function ScheduledSubjectsTab({ data, mallas, assignments, teacherUsers, onChanged, onFailed }: ScheduledSubjectsTabProps) {
  const [chosenMallaId, setChosenMallaId] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const offeredMallas = openMallas(mallas)
  const malla = offeredMallas.find((item) => item.id === chosenMallaId) ?? null
  const mallaCode = malla?.code ?? null
  const shownNames = (malla ? [malla] : offeredMallas).map(mallaLabel).join("\n")
  const rows = useMemo((): ScheduledRow[] => {
    const names = new Set(shownNames.split("\n"))

    return data.scheduledSubjects.filter((item) => names.has(item.malla_name ?? ""))
  }, [data.scheduledSubjects, shownNames])
  const namesMalla = malla === null && offeredMallas.length > 1
  const shiftOptions = data.options.shiftOptions
  const filter = useClientFilter(rows, searchable, filters, true)
  const sort = useTableSort(filter.items, namesMalla ? sortColumns : withoutMalla)
  const pagination = useClientPagination(sort.items, 20, `${mallaCode}|${filter.criteria}|${sort.criteria}`, true)
  const [planningId, setPlanningId] = useState<string | null>(null)
  const [planningOpen, setPlanningOpen] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selectedParallels, setSelectedParallels] = useState<string[]>([])
  const [selectedBare, setSelectedBare] = useState<string[]>([])
  const [selectionRows, setSelectionRows] = useState(rows)

  if (selectionRows !== rows) {
    setSelectionRows(rows)
    setSelectedParallels((current) => current.filter((id) => rows.some((item) => item.parallels.some((parallel) => parallel.id === id))))
    setSelectedBare((current) => current.filter((id) => rows.some((item) => item.subject_id === id)))
  }

  const cycleOptions = [
    ...new Map(
      rows.map((item) => [
        cycleKey(item),
        { value: cycleKey(item), label: item.subject_cycle === null ? "Sin ciclo" : String(item.subject_cycle), order: item.subject_cycle ?? Number.MAX_SAFE_INTEGER },
      ]),
    ).values(),
  ].sort((a, b) => a.order - b.order)
  const parallelOptions = [...new Set(rows.flatMap((item) => item.parallels.map((parallel) => parallel.code)))].sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
  const shiftChoices = [
    ...new Map(rows.flatMap((item) => item.parallels).map((parallel) => [shiftKey(parallel.shift), { value: shiftKey(parallel.shift), label: shiftLabel(parallel.shift, shiftOptions) }])).values(),
  ].sort((a, b) => a.label.localeCompare(b.label, "es"))
  const teacherByParallel = new Map(assignments.filter((item) => item.active).map((item) => [item.parallel_id, item.user_name]))
  const planning = rows.find((item) => item.subject_id === planningId) ?? null

  const subjectState = (item: ScheduledRow): CheckState => {
    const parallels = selectableParallels(item)
    if (parallels.length === 0) return selectedBare.includes(item.subject_id)
    const count = parallels.filter((parallel) => selectedParallels.includes(parallel.id)).length

    return count === 0 ? false : count === parallels.length ? true : "indeterminate"
  }
  const selectableItems = filter.items.filter(canPlan)
  const selectedRows = rows.filter((item) => subjectState(item) !== false)
  const showsParallelChecks = (item: ScheduledRow): boolean => selecting && canPlan(item) && subjectState(item) !== false
  const states = selectableItems.map(subjectState)
  const fullCount = states.filter((state) => state === true).length
  const someCount = states.filter((state) => state !== false).length
  const allSelected: CheckState = someCount === 0 ? false : fullCount === selectableItems.length ? true : "indeterminate"

  const setSubjects = (items: ScheduledRow[], checked: boolean): void => {
    const bare = items.filter((item) => selectableParallels(item).length === 0).map((item) => item.subject_id)
    const parallels = items.flatMap((item) => selectableParallels(item).map((parallel) => parallel.id))
    setSelectedBare((current) => (checked ? [...new Set([...current, ...bare])] : current.filter((id) => !bare.includes(id))))
    setSelectedParallels((current) => (checked ? [...new Set([...current, ...parallels])] : current.filter((id) => !parallels.includes(id))))
  }
  const toggleParallel = (id: string, checked: CheckState): void => {
    setSelectedParallels((current) => (checked === true ? [...new Set([...current, id])] : current.filter((item) => item !== id)))
  }
  const changeSelecting = (next: boolean): void => {
    setSelecting(next)
    setSelectedParallels([])
    setSelectedBare([])
  }

  const switchMalla = (mallaId: string): void => {
    setChosenMallaId(mallaId)
    filter.clear()
  }

  const openPlanning = (item: ScheduledRow): void => {
    setPlanningId(item.subject_id)
    setPlanningOpen(true)
  }

  const filterSelect = (key: string, id: string, label: string, placeholder: string, allLabel: string, options: { value: string; label: string }[]) => (
    <Field>
      <FieldLabel htmlFor={id} className="sr-only">
        {label}
      </FieldLabel>
      <Select value={filter.values[key]} onValueChange={(value) => filter.setValue(key, value)}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">{allLabel}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )

  const parallelSelectLabel = (item: ScheduledRow, code: string): string => `Seleccionar el paralelo ${code} de ${item.label}`

  if (offeredMallas.length === 0) return <EmptyState title="No hay mallas vigentes" description="Registre la malla de la carrera para programar sus materias" />

  const mallaToolbar = <MallaToolbar className="max-sm:max-w-none" mallas={offeredMallas} selected={malla} allLabel="Todas las mallas" disabled={bulkBusy} onSelect={switchMalla} />
  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {mallaToolbar}
        <EmptyState title="No hay materias en la malla" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {mallaToolbar}
      <ClientFilterBar
        filter={filter}
        inputId="scheduled-subjects-search"
        label="Buscar materia programada"
        placeholder="Buscar por materia"
        sort={sort}
        applied={[
          ...appliedFilter(filter.values.ciclo, cycleOptions.map((option) => ({ value: option.value, label: option.order === Number.MAX_SAFE_INTEGER ? option.label : `Ciclo ${option.label}` })), () => filter.setValue("ciclo", "all")),
          ...appliedFilter(filter.values.paralelo, parallelOptions.map((code) => ({ value: code, label: `Paralelo ${code}` })), () => filter.setValue("paralelo", "all")),
          ...appliedFilter(filter.values.jornada, shiftChoices, () => filter.setValue("jornada", "all"), "Jornada"),
        ]}
        filters={
          <>
            {filterSelect("ciclo", "scheduled-subject-cycle", "Ciclo", "Todos los ciclos", "Todos los ciclos", cycleOptions)}
            {filterSelect(
              "paralelo",
              "scheduled-subject-parallel",
              "Paralelo",
              "Todos los paralelos",
              "Todos los paralelos",
              parallelOptions.map((code) => ({ value: code, label: code })),
            )}
            {filterSelect("jornada", "scheduled-subject-shift", "Jornada", "Todas las jornadas", "Todas las jornadas", shiftChoices)}
          </>
        }
        actions={selecting || rows.some(canPlan) ? <SelectionToggle active={selecting} disabled={bulkBusy} onChange={changeSelecting} /> : null}
      />
      {selectedRows.length ? (
        <ParallelBulkActions
          items={selectedRows}
          parallelIds={selectedParallels}
          shiftOptions={shiftOptions}
          teacherUsers={teacherUsers}
          assignments={assignments}
          onChanged={onChanged}
          onFailed={onFailed}
          onClear={() => changeSelecting(false)}
          onBusyChange={setBulkBusy}
        />
      ) : null}
      <Table label="Materias programadas">
        <TableHeader>
          <TableRow>
            {selecting ? (
              <TableHead className="w-10" data-selection-column="">
                {selectableItems.length ? <Checkbox checked={allSelected} aria-label="Seleccionar las materias visibles" onCheckedChange={(checked) => setSubjects(selectableItems, checked === true)} /> : null}
              </TableHead>
            ) : null}
            <SortableHead sort={sort} column="subject">Materia</SortableHead>
            {namesMalla ? <SortableHead sort={sort} column="malla">Malla</SortableHead> : null}
            <SortableHead sort={sort} column="cycle" className="text-center">Ciclo</SortableHead>
            <TableHead>Paralelos</TableHead>
            <TableHead>Jornada</TableHead>
            <TableHead>Docente</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {!pagination.items.length ? (
            <TableEmpty colSpan={5 + (selecting ? 1 : 0) + (namesMalla ? 1 : 0)}>Ninguna materia coincide con la búsqueda</TableEmpty>
          ) : (
            pagination.items.map((item) => (
              <TableRow
                key={item.subject_id}
                className={!canPlan(item) ? "" : selecting ? "cursor-pointer" : clickableRowClass}
                onClick={(event) => {
                  if (canPlan(item)) activateRow(event.nativeEvent, () => (selecting ? setSubjects([item], subjectState(item) !== true) : openPlanning(item)))
                }}
              >
                {selecting ? (
                  <TableCell>
                    {canPlan(item) ? (
                      <Checkbox checked={subjectState(item)} aria-label={`Seleccionar ${item.label}`} onCheckedChange={(checked) => setSubjects([item], checked === true)} />
                    ) : null}
                  </TableCell>
                ) : null}
                <TableCell>
                  <span className="flex flex-wrap items-center gap-2">
                    {canPlan(item) && !selecting ? (
                      <button type="button" className={rowButtonClass} aria-haspopup="dialog" onClick={() => openPlanning(item)}>{item.subject_name}</button>
                    ) : (
                      item.subject_name
                    )}
                    {item.generates_syllabus === false ? <StatusBadge label="Sin sílabo" tone="info" /> : null}
                  </span>
                  {namesMalla ? <TableCardLine>{item.malla_name}</TableCardLine> : null}
                </TableCell>
                {namesMalla ? <TableCell data-card-hide="true">{item.malla_name}</TableCell> : null}
                <TableCell className={cn("text-center", item.subject_cycle === null && "text-muted-foreground")}>{item.subject_cycle === null ? "—" : item.subject_cycle}</TableCell>
                <TableCell data-card-hide="true" className="py-0 sm:min-w-0!">
                  {item.parallels.length ? (
                    <ul className="-mx-5 flex min-h-11 flex-col">
                      {item.parallels.map((parallel) => (
                        <li key={parallel.id} className="flex min-h-11 flex-1 items-center gap-2 border-border px-5 py-2 not-first:border-t">
                          {showsParallelChecks(item) && parallel.editable !== false ? (
                            <Checkbox
                              checked={selectedParallels.includes(parallel.id)}
                              aria-label={parallelSelectLabel(item, parallel.code)}
                              onCheckedChange={(checked) => toggleParallel(parallel.id, checked)}
                            />
                          ) : showsParallelChecks(item) ? (
                            <span className="size-4 shrink-0" aria-hidden="true" />
                          ) : null}
                          <span className="min-w-0 break-all">{parallel.code}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell data-card-hide="true" className="py-0">
                  {item.parallels.length ? (
                    <ul className="-mx-5 flex min-h-11 flex-col">
                      {item.parallels.map((parallel) => (
                        <li key={parallel.id} className="flex min-h-11 flex-1 items-center border-border px-5 py-2 not-first:border-t">
                          {shiftLabel(parallel.shift, shiftOptions)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell data-card-hide="true" className="py-0">
                  {item.parallels.length ? (
                    <ul className="-mx-5 flex min-h-11 flex-col">
                      {item.parallels.map((parallel) => (
                        <li
                          key={parallel.id}
                          className={cn("flex min-h-11 flex-1 items-center border-border px-5 py-2 not-first:border-t", !teacherByParallel.get(parallel.id) && "text-muted-foreground")}
                        >
                          {teacherByParallel.get(parallel.id) ?? "—"}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="sm:hidden" data-card-span="full">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Paralelos</p>
                  {item.parallels.length ? (
                    <ul className="flex flex-col divide-y divide-border rounded-md ring-1 ring-surface-ring">
                      {item.parallels.map((parallel) => (
                        <li key={parallel.id} className="flex flex-col gap-0.5 px-3 py-2">
                          <span className="flex items-center gap-2">
                            {showsParallelChecks(item) && parallel.editable !== false ? (
                              <Checkbox
                                checked={selectedParallels.includes(parallel.id)}
                                aria-label={parallelSelectLabel(item, parallel.code)}
                                onCheckedChange={(checked) => toggleParallel(parallel.id, checked)}
                              />
                            ) : null}
                            <span className="font-semibold">Paralelo {parallel.code}</span>
                            <span className="text-sm text-muted-foreground">{shiftLabel(parallel.shift, shiftOptions)}</span>
                          </span>
                          <span className={cn("text-sm", !teacherByParallel.get(parallel.id) && "text-muted-foreground")}>{teacherByParallel.get(parallel.id) ?? "Sin docente"}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-sm text-muted-foreground">Sin paralelos</span>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={pagination.meta} label="Paginación de materias programadas" onPageChange={pagination.setPage} />
      {planning ? (
        <ParallelCreationDialog
          key={`parallel-${planning.subject_id}`}
          open={planningOpen}
          onOpenChange={setPlanningOpen}
          subjectId={planning.subject_id}
          subjectLabel={planning.label}
          parallels={planning.parallels}
          shiftOptions={shiftOptions}
          teacherUsers={teacherUsers}
          assignments={assignments}
          onSaved={onChanged}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  )
}
