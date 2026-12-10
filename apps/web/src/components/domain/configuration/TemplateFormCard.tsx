"use client"

import { ArrowDown, ArrowUp, CircleAlert, Copy, FolderInput, Settings2, Trash2 } from "lucide-react"
import { useId, useState, type ReactNode } from "react"
import type { BlockDesignState, TemplateField, TemplatePreset, TemplateSectionPayload } from "@/api/template"
import { TemplateConditionTag } from "@/components/domain/configuration/TemplateConditionBadge"
import { tableName, TemplateFormFixedProperties } from "@/components/domain/configuration/TemplateFormFixedProperties"
import { TemplateFormGrid } from "@/components/domain/configuration/TemplateFormGrid"
import { withTableRepeat } from "@/components/domain/configuration/templateGrid"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { AiReadMenuItem, TemplateFormSettings } from "@/components/domain/configuration/TemplateFormSettings"
import { TemplateFormTableDesign } from "@/components/domain/configuration/TemplateFormTableDesign"
import type { EarlierList, TableShape } from "@/components/domain/configuration/TemplateTableDesigner"
import { TemplateFormMixedCard } from "@/components/domain/configuration/TemplateFormMixedCard"
import { cardCatalog, TemplateFormTextCard } from "@/components/domain/configuration/TemplateFormTextCard"
import { TemplateFormTypeMenu } from "@/components/domain/configuration/TemplateFormTypeMenu"
import { TemplateScaleSettings, type ScaleSettingName } from "@/components/domain/configuration/TemplateScaleSettings"
import { problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import {
  cardLabel,
  cardOf,
  changeType,
  designedType,
  entriesTable,
  fieldBlocks,
  FIXED_TABLE_TYPE,
  LIST_TYPE,
  losesOptions,
  losesTable,
  TABLE_TYPE,
  withFixedTable,
  withQuestion,
  type FormCard,
  type Question,
  type QuestionChange,
  type QuestionType,
} from "@/components/domain/configuration/templateFormModel"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { templateRuntime } from "@/lib/blocks/runtime"
import { cn } from "@/lib/utils"
import { fieldFiller } from "@/types/configuration"
import {
  FREE_TEXT_KIND,
  LIST_KIND,
  NUMBER_KIND,
  RESPONSE_HELP_LENGTH,
  SCALE_KIND,
  TABLE_KIND,
  responseScale,
} from "@silabos/shared/lib/responseKinds"
import { repeatOf } from "@silabos/shared/lib/responseTable"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateFormCardProps = {
  draft: TemplateDraft
  section: TemplateSectionPayload
  field: TemplateField
  index: number
  sections: TemplateSectionPayload[]
  problems: DraftProblem[]
  selected: boolean
  autoFocus: boolean
  handle?: ReactNode
  designs?: Record<string, BlockDesignState>
  variables?: TemplateVariable[]
  presets?: TemplatePreset[]
  onSelect: () => void
  onCreated: (id: string) => void
  onRemoved: (card: FormCard) => void
}

const MARKERS: Record<string, OptionMarker> = { opciones: "radio", casillas: "check", desplegable: "radio" }
const SCALE_NUMBERS: ScaleSettingName[] = ["scaleMin", "scaleMax"]

const earlierLists = (draft: TemplateDraft, sections: TemplateSectionPayload[], field: TemplateField, designs: Record<string, BlockDesignState> | undefined): EarlierList[] => {
  const before = sections.flatMap((section) => section.fields).findIndex((item) => item.id === field.id)
  const fields = sections.flatMap((section) => section.fields).slice(0, Math.max(0, before))
  return fields.flatMap((item) =>
    fieldBlocks(item).flatMap((kind) => {
      const definition = draft.tables[kind]?.definition ?? templateRuntime().definition?.blocks[kind]
      const design = draft.tables[kind]?.design ?? designs?.[kind]?.design
      const name = item.label.trim() || tableName(kind) || "Sin título"
      const lists = definition ? Object.entries(definition.value).filter(([, schema]) => schema.type === "array").map(([list]) => list) : design ? [design.list] : []
      return lists.map((list) => ({ value: `${item.key}/${list}`, label: name }))
    }),
  )
}

const NO_VARIABLES: TemplateVariable[] = []
const SHAPE_TYPES: Record<TableShape, QuestionType> = { rows: TABLE_TYPE, entries: LIST_TYPE, fixed: FIXED_TABLE_TYPE }
const shapeOf = (type: QuestionType): TableShape => (type.id === LIST_TYPE.id ? "entries" : type.id === FIXED_TABLE_TYPE.id ? "fixed" : "rows")

const scaleValues = (question: Question) => {
  const scale = responseScale(question.attrs ?? {})
  return { scaleMin: String(scale.min), scaleMax: String(scale.max), minLabel: scale.minLabel, maxLabel: scale.maxLabel }
}

export function TemplateFormCard({ draft, section, field, index, sections, problems, selected, autoFocus, handle, designs, variables, presets, onSelect, onCreated, onRemoved }: TemplateFormCardProps) {
  const id = useId()
  const [helpOpen, setHelpOpen] = useState(false)
  const [pendingType, setPendingType] = useState<QuestionType | null>(null)
  const [newShape, setNewShape] = useState<TableShape | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const designOf = (kind: string) => (draft.tables[kind] ? draft.tables[kind].design : (designs?.[kind]?.design ?? null))
  const card = withFixedTable(cardOf(field), field, (kind) => designOf(kind)?.shape === "fixed")
  const question = card.kind === "pregunta" ? card.question : null
  const creatingTable = newShape !== null && question !== null
  const gridTable = question?.type.kind === TABLE_KIND && !creatingTable ? (question.attrs?.table ?? null) : null
  const blocks = fieldBlocks(field)
  const blockName = blocks.map(tableName).find(Boolean) ?? null
  const shownTable = card.kind === "tabla" ? draft.tables[card.block] : undefined
  const tableDesign = card.kind !== "tabla" ? null : designOf(card.block)
  const tableType =
    card.kind !== "tabla" ? TABLE_TYPE : tableDesign?.shape === "fixed" ? FIXED_TABLE_TYPE : entriesTable(tableDesign, shownTable?.definition ?? templateRuntime().definition?.blocks[card.block]) ? LIST_TYPE : TABLE_TYPE
  const listShown = creatingTable ? newShape === "entries" : card.kind === "tabla" && tableType === LIST_TYPE
  const fixedShown = creatingTable ? newShape === "fixed" : card.kind === "tabla" && tableType === FIXED_TABLE_TYPE
  const systemData = fixedShown ? cardCatalog(draft, variables ?? NO_VARIABLES).map((item) => ({ value: item.key, label: item.label || item.key })) : []
  const editable = draft.editable
  const helpShown = helpOpen || Boolean(field.help)
  const others = sections.filter((item) => item.id !== section.id)
  const paragraph = question && !creatingTable && question.type.kind === FREE_TEXT_KIND && !question.type.singleLine ? question : null

  const writeQuestion = (current: Question, change: QuestionChange): void => draft.setFieldContent(field.id, withQuestion(field.content, current, change))
  const setScale = (current: Question, name: ScaleSettingName, value: string): void => writeQuestion(current, { settings: { [name]: SCALE_NUMBERS.includes(name) ? Number(value) : value } })
  const applyType = (current: Question, type: QuestionType): void => {
    if (designedType(type)) setNewShape(shapeOf(type))
    else writeQuestion(current, changeType(current, type))
  }
  const chooseType = (type: QuestionType): void => {
    if (!question) return
    if (creatingTable) {
      setNewShape(null)
      if (type.id === question.type.id) return
    }
    if (losesOptions(question, type) || losesTable(question, type)) setPendingType(type)
    else applyType(question, type)
  }
  const confirmType = (): void => {
    if (question && pendingType) applyType(question, pendingType)
    setPendingType(null)
  }
  const toggleHelp = (shown: boolean): void => {
    setHelpOpen(shown)
    if (!shown && field.help) draft.setFieldHelp(field.id, "")
  }
  const duplicate = (): void => {
    const created = draft.duplicateField(field.id)
    if (created) onCreated(created)
  }
  const remove = (): void => {
    draft.removeField(field.id)
    onRemoved(card)
  }

  return (
    <div
      data-field-card={field.id}
      data-card-kind={card.kind === "pregunta" ? card.question.type.id : card.kind}
      data-selected={selected || undefined}
      className="relative"
      onPointerDown={onSelect}
      onFocusCapture={onSelect}
    >
      <div className={cn("inline-flex items-center gap-1 rounded-t-md py-0.5 pr-3 pl-1 text-xs font-medium", selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")} data-card-tab>
        {handle}
        <span data-card-number>{`Pregunta ${index + 1}`}</span>
      </div>
      <article
        aria-label={field.label.trim() || blockName || (card.kind === "tabla" ? tableType.label : cardLabel(card))}
        className={cn(
          "relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-lg border bg-card p-4 shadow-xs sm:p-6",
          selected && "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary",
          problems.length > 0 && "ring-1 ring-destructive/60",
        )}
      >
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <Input
              value={field.label}
              aria-label="Nombre"
              placeholder={question ? "Escriba la pregunta" : (blockName ?? "Escriba el nombre")}
              maxLength={180}
              autoFocus={autoFocus && card.kind !== "texto-fijo" && card.kind !== "texto-respuestas"}
              disabled={!editable}
              required
              aria-invalid={field.label.trim() === "" || undefined}
              className="min-w-0 flex-1"
              data-card-name
              onChange={(event) => draft.renameField(field.id, event.target.value)}
            />
            <span aria-hidden="true" className="-ml-0.5 self-start text-base leading-none text-destructive-text" title="Obligatorio">*</span>
          </div>
          {question ? (
            <TemplateFormTypeMenu value={creatingTable ? SHAPE_TYPES[newShape ?? "rows"] : question.type} disabled={!editable} onChoose={chooseType} />
          ) : card.kind === "tabla" ? (
            <TemplateFormTypeMenu value={tableType} disabled onChoose={() => {}} />
          ) : (
            <span className="flex h-9 items-center rounded-md bg-muted px-3 text-sm text-muted-foreground sm:w-60" data-card-type>{cardLabel(card)}</span>
          )}
          <DropdownMenu>
            <IconTooltip label="Ajustes">
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Ajustes" className="shrink-0 self-center" disabled={!editable} data-card-more data-card-settings-open>
                  <Settings2 aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </IconTooltip>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuGroup>
                {question?.type.kind && !creatingTable ? (
                  <DropdownMenuCheckboxItem checked={question.required} data-card-required onCheckedChange={(required) => writeQuestion(question, { required })}>
                    Obligatoria
                  </DropdownMenuCheckboxItem>
                ) : null}
                <DropdownMenuCheckboxItem checked={fieldFiller(field) === "docente"} data-teacher-edits onCheckedChange={(on) => draft.setFieldFiller(field.id, on ? "docente" : "institucional")}>
                  El docente puede modificarlo
                </DropdownMenuCheckboxItem>
                <AiReadMenuItem draft={draft} field={field} />
                <DropdownMenuCheckboxItem checked={helpShown} onCheckedChange={toggleHelp}>Ayuda para el docente</DropdownMenuCheckboxItem>
                {gridTable ? (
                  <DropdownMenuCheckboxItem checked={repeatOf(gridTable) !== null} data-table-repeat onCheckedChange={(on) => writeQuestion(question!, { settings: { table: withTableRepeat(gridTable, on) } })}>
                    El docente puede agregar más tablas como esta
                  </DropdownMenuCheckboxItem>
                ) : null}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem disabled={index === 0} onSelect={() => draft.moveField(section.id, index, -1)}>
                  <ArrowUp aria-hidden="true" />
                  Subir
                </DropdownMenuItem>
                <DropdownMenuItem disabled={index === section.fields.length - 1} onSelect={() => draft.moveField(section.id, index, 1)}>
                  <ArrowDown aria-hidden="true" />
                  Bajar
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={others.length === 0}>
                    <FolderInput aria-hidden="true" />
                    Mover a otra sección
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-w-80">
                    {others.map((target) => (
                      <DropdownMenuItem key={target.id} onSelect={() => draft.moveFieldTo(field.id, target.id, target.fields.length)}>
                        <span className="truncate">{target.title.trim() || "Sección sin título"}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                  <Settings2 aria-hidden="true" />
                  Más ajustes…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={duplicate}>
                  <Copy aria-hidden="true" />
                  Duplicar
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={remove}>
                  <Trash2 aria-hidden="true" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex min-w-0 flex-col gap-4 not-has-[>:not(:empty)]:hidden" data-card-body>
          {helpShown ? (
            <div className="flex items-start gap-1">
              <Input
                value={field.help ?? ""}
                aria-label="Ayuda para el docente"
                placeholder="Escriba la ayuda para el docente"
                maxLength={RESPONSE_HELP_LENGTH}
                disabled={!editable}
                required
                aria-invalid={(field.help ?? "").trim() === "" || undefined}
                className="min-w-0 flex-1"
                data-card-help
                onChange={(event) => draft.setFieldHelp(field.id, event.target.value)}
              />
              <span aria-hidden="true" className="-ml-0.5 self-start text-base leading-none text-destructive-text" title="Obligatorio">*</span>
            </div>
          ) : null}

          <div data-card-condition className="empty:hidden">
            <TemplateConditionTag fieldId={field.id} sectionId={section.id} draft={draft} onOpen={() => setSettingsOpen(true)} />
          </div>

          {creatingTable ? (
            <TemplateFormTableDesign
              key={newShape}
              draft={draft}
              field={field}
              design={null}
              shape={newShape ?? "rows"}
              lists={listShown ? earlierLists(draft, sections, field, designs) : []}
              variables={systemData}
              onCancel={() => setNewShape(null)}
              onCreated={() => setNewShape(null)}
            />
          ) : question && MARKERS[question.type.id] ? (
            <TemplateFormOptions value={question.options} marker={MARKERS[question.type.id]!} disabled={!editable} onValueChange={(options) => writeQuestion(question, { options })} />
          ) : question?.type.singleLine ? (
null
          ) : question?.type.kind === NUMBER_KIND ? (
            <Field orientation="horizontal" className="w-fit">
              <Switch
                id={`${id}-decimals`}
                checked={question.attrs?.decimals === true}
                disabled={!editable}
                data-card-decimals
                onCheckedChange={(decimals) => writeQuestion(question, { settings: { decimals } })}
              />
              <FieldContent>
                <FieldLabel htmlFor={`${id}-decimals`}>Con decimales</FieldLabel>
                <FieldDescription>Se escriben con coma, como 12,50</FieldDescription>
              </FieldContent>
            </Field>
          ) : question?.type.kind === TABLE_KIND && question.attrs?.table ? (
            <TemplateFormGrid
              table={question.attrs.table}
              label={field.label.trim() || "Tabla"}
              editable={editable}
              onTableChange={(table) => writeQuestion(question, { settings: { table } })}
              onUndo={() => draft.undo()}
              onRedo={() => draft.redo()}
            />
          ) : question?.type.kind === SCALE_KIND ? (
            <div className="flex flex-col gap-3" data-card-scale>
              <TemplateScaleSettings values={scaleValues(question)} disabled={!editable} onValueChange={(name, value) => setScale(question, name, value)} />
            </div>
          ) : question?.type.kind === FREE_TEXT_KIND ? (
null
          ) : card.kind === "tabla" && tableDesign ? (
            <div className="flex min-w-0 flex-col gap-3">
              <TemplateFormTableDesign draft={draft} field={field} design={tableDesign} lists={listShown ? earlierLists(draft, sections, field, designs) : []} variables={systemData} />
            </div>
          ) : (card.kind === "tabla" || card.kind === "diseno-fijo") && blocks.length ? (
            <TemplateFormFixedProperties draft={draft} kinds={blocks} name={field.label.trim()} selected={selected} variables={variables} />
          ) : card.kind === "texto-fijo" ? (
            <TemplateFormTextCard draft={draft} field={field} editable={editable} variables={variables} autoFocus={autoFocus} />
          ) : card.kind === "texto-respuestas" ? (
            <TemplateFormMixedCard draft={draft} field={field} editable={editable} variables={variables} autoFocus={autoFocus} />
          ) : null}

          {problems.length ? (
            <div className="flex flex-col gap-1 text-sm text-destructive-text" data-card-problems>
              <p className="flex items-center gap-1 font-medium">
                <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                {problemCount(problems.length)}
              </p>
              <ul className="flex flex-col gap-1 pl-5">
                {problems.map((problem, position) => <li key={position} data-problem>{problem.message}</li>)}
              </ul>
            </div>
          ) : null}
        </div>
      </article>

      <TemplateFormSettings
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        draft={draft}
        sectionId={section.id}
        field={field}
        name={field.label.trim() || blockName || ""}
        entries={question?.type.kind === LIST_KIND ? { minEntries: question.attrs?.minEntries, maxEntries: question.attrs?.maxEntries, onChange: (settings) => writeQuestion(question, { settings }) } : null}
        format={paragraph ? { checked: paragraph.format, onChange: (format) => writeQuestion(paragraph, { format }) } : null}
        presets={presets}
      />

      <AlertDialog open={pendingType !== null} onOpenChange={(open) => { if (!open) setPendingType(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cambiar el tipo de pregunta?</AlertDialogTitle>
            <AlertDialogDescription>{question?.type.kind === TABLE_KIND ? "Se perderá la tabla de esta pregunta. Puede recuperarla con Ctrl+Z." : "Se perderán las opciones de esta pregunta. Puede recuperarlas con Ctrl+Z."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmType}>Cambiar tipo</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
