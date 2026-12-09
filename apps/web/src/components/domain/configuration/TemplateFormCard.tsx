"use client"

import { ArrowDown, ArrowUp, CircleAlert, Copy, Ellipsis, FolderInput, Settings2, Trash2 } from "lucide-react"
import { useId, useState, type ReactNode } from "react"
import type { BlockDesignState, TemplateField, TemplatePreset, TemplateSectionPayload } from "@/api/template"
import { TemplateConditionTag } from "@/components/domain/configuration/TemplateConditionBadge"
import { tableName, TemplateFormFixedProperties } from "@/components/domain/configuration/TemplateFormFixedProperties"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { TemplateFormSettings } from "@/components/domain/configuration/TemplateFormSettings"
import { TemplateFormTableDesign } from "@/components/domain/configuration/TemplateFormTableDesign"
import type { EarlierList, TableShape } from "@/components/domain/configuration/TemplateTableDesigner"
import { TemplateFormMixedCard } from "@/components/domain/configuration/TemplateFormMixedCard"
import { TemplateFormTextCard } from "@/components/domain/configuration/TemplateFormTextCard"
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
  LIST_DESCRIPTION,
  LIST_TYPE,
  losesOptions,
  TABLE_TYPE,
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { templateRuntime } from "@/lib/blocks/runtime"
import { cn } from "@/lib/utils"
import {
  FREE_TEXT_KIND,
  NUMBER_KIND,
  RESPONSE_HELP_LENGTH,
  RESPONSE_NUMBER_FORMATS,
  RESPONSE_TEXT_LENGTH,
  SCALE_KIND,
  responseScale,
  responseSetting,
  type ResponseNumberFormat,
} from "@silabos/shared/lib/responseKinds"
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

const DESCRIPTIONS: Record<Exclude<FormCard["kind"], "pregunta">, string> = {
  tabla: "El docente agrega las filas que necesite.",
  "texto-fijo": "Se imprime igual en todos los sílabos. El docente no lo cambia.",
  "texto-respuestas": "El docente llena las respuestas dentro del texto.",
  "diseno-fijo": "Conserva el diseño de la UEB en el documento.",
}
const MARKERS: Record<string, OptionMarker> = { opciones: "radio", casillas: "check", desplegable: "number" }
const SHORT_LIMIT = `Una sola línea, de hasta ${RESPONSE_TEXT_LENGTH} caracteres.`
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
  const card = cardOf(field)
  const question = card.kind === "pregunta" ? card.question : null
  const creatingTable = newShape !== null && question !== null
  const blocks = fieldBlocks(field)
  const blockName = blocks.map(tableName).find(Boolean) ?? null
  const shownTable = card.kind === "tabla" ? draft.tables[card.block] : undefined
  const tableDesign = card.kind !== "tabla" ? null : shownTable ? shownTable.design : (designs?.[card.block]?.design ?? null)
  const tableType = card.kind === "tabla" && entriesTable(tableDesign, shownTable?.definition ?? templateRuntime().definition?.blocks[card.block]) ? LIST_TYPE : TABLE_TYPE
  const listShown = creatingTable ? newShape === "entries" : card.kind === "tabla" && tableType === LIST_TYPE
  const editable = draft.editable
  const helpShown = helpOpen || Boolean(field.help)
  const others = sections.filter((item) => item.id !== section.id)
  const paragraph = question && !creatingTable && question.type.kind === FREE_TEXT_KIND && !question.type.singleLine ? question : null

  const writeQuestion = (current: Question, change: QuestionChange): void => draft.setFieldContent(field.id, withQuestion(field.content, current, change))
  const setScale = (current: Question, name: ScaleSettingName, value: string): void => writeQuestion(current, { settings: { [name]: SCALE_NUMBERS.includes(name) ? Number(value) : value } })
  const applyType = (current: Question, type: QuestionType): void => {
    if (designedType(type)) setNewShape(type.id === LIST_TYPE.id ? "entries" : "rows")
    else writeQuestion(current, changeType(current, type))
  }
  const chooseType = (type: QuestionType): void => {
    if (!question) return
    if (creatingTable) {
      setNewShape(null)
      if (type.id === question.type.id) return
    }
    if (losesOptions(question, type)) setPendingType(type)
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
      <article
        aria-label={field.label.trim() || blockName || (card.kind === "tabla" ? tableType.label : cardLabel(card))}
        className={cn(
          "flex min-w-0 flex-col gap-4 rounded-lg border border-l-4 bg-card p-4 shadow-xs sm:p-6",
          selected ? "border-l-primary" : "border-l-transparent",
          problems.length > 0 && "ring-1 ring-destructive/60",
        )}
      >
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {handle}
            <Input
              value={field.label}
              aria-label="Nombre"
              placeholder={question ? "Pregunta sin título" : (blockName ?? "Sin título")}
              maxLength={180}
              autoFocus={autoFocus && card.kind !== "texto-fijo" && card.kind !== "texto-respuestas"}
              disabled={!editable}
              className="min-w-0 flex-1"
              data-card-name
              onChange={(event) => draft.renameField(field.id, event.target.value)}
            />
          </div>
          {question ? (
            <TemplateFormTypeMenu value={creatingTable ? (newShape === "entries" ? LIST_TYPE : TABLE_TYPE) : question.type} disabled={!editable} onChoose={chooseType} />
          ) : card.kind === "tabla" ? (
            <TemplateFormTypeMenu value={tableType} disabled onChoose={() => {}} />
          ) : (
            <span className="flex h-9 items-center rounded-md bg-muted px-3 text-sm text-muted-foreground sm:w-60" data-card-type>{cardLabel(card)}</span>
          )}
        </div>

        {helpShown ? (
          <Input
            value={field.help ?? ""}
            aria-label="Ayuda"
            placeholder="Ayuda para el docente"
            maxLength={RESPONSE_HELP_LENGTH}
            disabled={!editable}
            data-card-help
            onChange={(event) => draft.setFieldHelp(field.id, event.target.value)}
          />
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
            onCancel={() => setNewShape(null)}
            onCreated={() => setNewShape(null)}
          />
        ) : question && MARKERS[question.type.id] ? (
          <TemplateFormOptions value={question.options} marker={MARKERS[question.type.id]!} disabled={!editable} onValueChange={(options) => writeQuestion(question, { options })} />
        ) : question?.type.singleLine ? (
          <div className="flex flex-col gap-1" data-card-short>
            <p className="border-b border-dashed pb-1 text-sm text-muted-foreground">Texto de respuesta corta</p>
            <p className="text-sm text-muted-foreground">{SHORT_LIMIT}</p>
          </div>
        ) : question?.type.kind === NUMBER_KIND ? (
          <Field className="sm:max-w-60">
            <FieldLabel htmlFor={`${id}-number-format`}>Formato</FieldLabel>
            <NativeSelect
              id={`${id}-number-format`}
              value={question.attrs ? (responseSetting(question.attrs, "numberFormat") ?? "numero") : "numero"}
              disabled={!editable}
              data-card-number-format
              onChange={(event) => writeQuestion(question, { settings: { numberFormat: event.target.value as ResponseNumberFormat } })}
            >
              {RESPONSE_NUMBER_FORMATS.map((format) => (
                <NativeSelectOption key={format.value} value={format.value}>
                  {format.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        ) : question?.type.kind === SCALE_KIND ? (
          <div className="flex flex-col gap-3" data-card-scale>
            <TemplateScaleSettings values={scaleValues(question)} disabled={!editable} onValueChange={(name, value) => setScale(question, name, value)} />
          </div>
        ) : question?.type.kind === FREE_TEXT_KIND ? (
          <p className="border-b border-dashed pb-1 text-sm text-muted-foreground" data-card-long>Texto de respuesta larga</p>
        ) : card.kind === "tabla" && tableDesign ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm text-muted-foreground" data-card-description>{listShown ? LIST_DESCRIPTION : DESCRIPTIONS.tabla}</p>
            <TemplateFormTableDesign draft={draft} field={field} design={tableDesign} lists={listShown ? earlierLists(draft, sections, field, designs) : []} />
          </div>
        ) : (card.kind === "tabla" || card.kind === "diseno-fijo") && blocks.length ? (
          <TemplateFormFixedProperties draft={draft} kinds={blocks} name={field.label.trim()} description={listShown ? LIST_DESCRIPTION : DESCRIPTIONS[card.kind]} selected={selected} variables={variables} />
        ) : card.kind === "texto-fijo" ? (
          <TemplateFormTextCard draft={draft} field={field} editable={editable} variables={variables} autoFocus={autoFocus} />
        ) : card.kind === "texto-respuestas" ? (
          <TemplateFormMixedCard draft={draft} field={field} editable={editable} variables={variables} autoFocus={autoFocus} />
        ) : card.kind !== "pregunta" ? (
          <p className="text-sm text-muted-foreground" data-card-description>{DESCRIPTIONS[card.kind]}</p>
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

        <div className="flex flex-wrap items-center gap-1 border-t pt-3" data-card-actions>
          <Button type="button" variant="ghost" size="sm" className="-ml-1.5" data-card-settings-open onClick={() => setSettingsOpen(true)}>
            <Settings2 data-icon="inline-start" aria-hidden="true" />
            Ajustes
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <IconTooltip label="Duplicar">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Duplicar" disabled={!editable} onClick={duplicate}>
                <Copy aria-hidden="true" />
              </Button>
            </IconTooltip>
            <IconTooltip label="Eliminar">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Eliminar" disabled={!editable} onClick={remove}>
                <Trash2 aria-hidden="true" />
              </Button>
            </IconTooltip>
            {question?.type.kind && !creatingTable ? (
              <Field orientation="horizontal" className="w-fit gap-2 border-l pl-3">
                <FieldLabel htmlFor={`${id}-required`} className="text-sm">Obligatoria</FieldLabel>
                <Switch id={`${id}-required`} checked={question.required} disabled={!editable} data-card-required onCheckedChange={(required) => writeQuestion(question, { required })} />
              </Field>
            ) : null}
            <DropdownMenu>
              <IconTooltip label="Más">
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Más" disabled={!editable} data-card-more>
                    <Ellipsis aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </IconTooltip>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuGroup>
                  <DropdownMenuCheckboxItem checked={helpShown} onCheckedChange={toggleHelp}>Ayuda</DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={field.label_in_document !== false} onCheckedChange={(shown) => draft.setFieldLabelVisible(field.id, shown)}>
                    Mostrar el nombre en el documento
                  </DropdownMenuCheckboxItem>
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
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </article>

      <TemplateFormSettings
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        draft={draft}
        sectionId={section.id}
        field={field}
        name={field.label.trim() || blockName || ""}
        format={paragraph ? { checked: paragraph.format, onChange: (format) => writeQuestion(paragraph, { format }) } : null}
        presets={presets}
      />

      <AlertDialog open={pendingType !== null} onOpenChange={(open) => { if (!open) setPendingType(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cambiar el tipo de pregunta?</AlertDialogTitle>
            <AlertDialogDescription>Se perderán las opciones de esta pregunta. Puede recuperarlas con «Deshacer».</AlertDialogDescription>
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
