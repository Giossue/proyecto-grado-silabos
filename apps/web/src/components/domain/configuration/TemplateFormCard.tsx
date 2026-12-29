"use client"

import { CircleAlert, Copy, Ellipsis, Settings2, Trash2 } from "lucide-react"
import { useId, useState, type ReactNode } from "react"
import type { TemplateField, TemplateSectionPayload } from "@/api/template"
import { TemplateConditionTag } from "@/components/domain/configuration/TemplateConditionBadge"
import { TemplateFormGrid } from "@/components/domain/configuration/TemplateFormGrid"
import { withTableRepeat } from "@/components/domain/configuration/templateGrid"
import { FORM_LABEL } from "@/components/domain/configuration/templateFormLabel"
import { TemplateFormOptions, type OptionMarker } from "@/components/domain/configuration/TemplateFormOptions"
import { TemplateFormSettings } from "@/components/domain/configuration/TemplateFormSettings"
import { TemplateFormTypeMenu, TYPE_ICONS } from "@/components/domain/configuration/TemplateFormTypeMenu"
import { TemplateRemoveDialog } from "@/components/domain/configuration/TemplateRemoveDialog"
import { TemplateFormConditionBuilder } from "@/components/domain/configuration/TemplateFormConditionBuilder"
import { TemplateNumberLimits } from "@/components/domain/configuration/TemplateNumberLimits"
import { TemplateFormTextRule } from "@/components/domain/configuration/TemplateFormTextRule"
import { TemplateScaleSettings, type ScaleSettingName } from "@/components/domain/configuration/TemplateScaleSettings"
import { countInDocument, NO_QUESTIONS } from "@/components/domain/configuration/templateDocumentQuestions"
import { shownBy, shownWith } from "@/components/domain/configuration/templateFormNesting"
import { questionName } from "@/components/domain/configuration/templateConditionSources"
import { problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { typeChange } from "@/components/domain/configuration/templateTypeChange"
import { cardLabel, cardOf, withQuestion, type Question, type QuestionChange, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { InfoTooltip } from "@/components/domain/InfoTooltip"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Fold } from "@/components/domain/Fold"
import { cn } from "@/lib/utils"
import {
  FREE_TEXT_KIND,
  LIST_KIND,
  NUMBER_KIND,
  RESPONSE_HELP_LENGTH,
  SCALE_KIND,
  TABLE_KIND,
  responseScale,
  type ResponseOption,
  type ResponseSettings,
} from "@silabos/shared/lib/responseKinds"
import { repeatOf, tableResponses } from "@silabos/shared/lib/responseTable"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateFormCardProps = {
  draft: TemplateDraft
  section: TemplateSectionPayload
  field: TemplateField
  number: string
  problems: DraftProblem[]
  selected: boolean
  autoFocus: boolean
  handle?: ReactNode
  variables?: TemplateVariable[]
  onSelect: () => void
  onCreated: (id: string) => void
  onRemoved: () => void
  ruleAsked?: boolean
  documentQuestions?: readonly string[]
  onRuleUnfinished?: (fieldId: string, unfinished: boolean) => void
}

const MARKERS: Record<string, OptionMarker> = { casillas: "check", desplegable: "number" }
const SCALE_NUMBERS: ScaleSettingName[] = ["scaleMin", "scaleMax"]

const withinDecimals = (decimals: boolean, { minValue, maxValue }: ResponseSettings): ResponseSettings =>
  decimals ? { decimals } : { decimals, minValue: minValue === undefined ? undefined : Math.ceil(minValue), maxValue: maxValue === undefined ? undefined : Math.floor(maxValue) }

const scaleValues = (question: Question) => {
  const scale = responseScale(question.attrs ?? {})
  return { scaleMin: String(scale.min), scaleMax: String(scale.max), minLabel: scale.minLabel, maxLabel: scale.maxLabel }
}

type CardFrameProps = Pick<TemplateFormCardProps, "field" | "number" | "problems" | "selected" | "handle" | "onSelect"> & {
  kind: string
  label: string
  dialogs?: ReactNode
  children: ReactNode
}

function CardFrame({ field, number, problems, selected, handle, onSelect, kind, label, dialogs, children }: CardFrameProps) {
  return (
    <div
      data-field-card={field.id}
      data-card-kind={kind}
      data-selected={selected || undefined}
      className="relative"
      onPointerDown={onSelect}
      onFocusCapture={onSelect}
    >
      <div className={cn("relative z-10 -mb-px flex w-fit items-center gap-1 rounded-t-md py-0.5 pr-3 pl-1 text-xs font-medium", selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")} data-card-tab>
        {handle}
        <span data-card-number>{`Pregunta ${number}`}</span>
      </div>
      <article
        aria-label={field.label.trim() || label}
        className={cn(
          "relative flex min-w-0 flex-col overflow-hidden rounded-lg rounded-tl-none border bg-card shadow-xs",
          selected ? "gap-4 border-l-primary p-4 before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary sm:p-6" : "gap-2 p-3 hover:bg-muted/40 sm:px-6 sm:py-3",
          problems.length > 0 && "ring-1 ring-destructive/60",
        )}
      >
        {children}
      </article>
      {dialogs}
    </div>
  )
}

function EarlierCard({ draft, field, documentQuestions = NO_QUESTIONS, onRemoved, ...frame }: TemplateFormCardProps) {
  const card = cardOf(field)
  const [removing, setRemoving] = useState(false)
  const remove = (): void => {
    draft.removeField(field.id)
    onRemoved()
  }

  return (
    <CardFrame {...frame} field={field} kind={card.kind} label={cardLabel(card)} dialogs={<TemplateRemoveDialog open={removing} onOpenChange={setRemoving} what="la pregunta" name={field.label.trim()} inDocument={countInDocument([field], documentQuestions)} onConfirm={remove} />}>
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-medium break-words">{field.label.trim() || "Sin nombre"}</p>
          <p className="text-sm text-muted-foreground">Es del formato anterior. Elimínela y créela de nuevo</p>
        </div>
        <Button type="button" variant="destructive-outline" size="sm" className="self-start sm:self-center" disabled={!draft.editable} data-card-remove onClick={() => setRemoving(true)}>
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Eliminar
        </Button>
      </div>
    </CardFrame>
  )
}

export function TemplateFormCard(props: TemplateFormCardProps) {
  const card = cardOf(props.field)
  return card.kind === "pregunta" ? <QuestionCard {...props} question={card.question} /> : <EarlierCard {...props} />
}

function QuestionCard({ draft, section, field, number, problems, selected, autoFocus, handle, variables, question, ruleAsked, documentQuestions = NO_QUESTIONS, onRuleUnfinished, onSelect, onCreated, onRemoved }: TemplateFormCardProps & { question: Question }) {
  const id = useId()
  const [helpOpen, setHelpOpen] = useState(autoFocus)
  const [textOpen, setTextOpen] = useState(false)
  const [validationOpen, setValidationOpen] = useState(false)
  const [conditionOpen, setConditionOpen] = useState(false)
  const [pendingType, setPendingType] = useState<QuestionType | null>(null)
  const [typeWarning, setTypeWarning] = useState("")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const kind = question.type.kind
  const TypeIcon = TYPE_ICONS[question.type.id]
  const gridTable = kind === TABLE_KIND ? (question.attrs?.table ?? null) : null
  const editable = draft.editable
  const fixedTable = gridTable !== null && tableResponses(gridTable).length === 0
  const helpShown = !fixedTable && (helpOpen || Boolean(field.help))
  const takesText = question.type.id === "parrafo"
  const textShown = takesText && (textOpen || Boolean(field.texto_inicial))
  const conditionShown = conditionOpen || Boolean(field.show_if)
  const toggleCondition = (shown: boolean): void => {
    setConditionOpen(shown)
    if (!shown && field.show_if) draft.setFieldRules(field.id, "o", [])
  }
  const takesValidation = question.type.id === "corta"
  const validationShown = takesValidation && (validationOpen || Boolean(question.attrs?.textRule))
  const fields = draft.sections.flatMap((item) => item.fields)
  const removedWith = shownBy(fields, field.id)
  const dependents = (options: string[]): string[] => shownWith(fields, field, options).map(questionName)

  const writeQuestion = (change: QuestionChange): void => draft.setFieldContent(field.id, withQuestion(field.content, question, change))
  const setScale = (name: ScaleSettingName, value: string): void => writeQuestion({ settings: { [name]: SCALE_NUMBERS.includes(name) ? Number(value) : value } })
  const applyType = (type: QuestionType): void => {
    const { content, cleared, dropped, dependents: lost } = typeChange(field, question, type, fields)
    if (Object.keys(cleared).length || lost.length) draft.changeChoices(field.id, { content, ...cleared }, dropped)
    else draft.setFieldContent(field.id, content)
  }
  const chooseType = (type: QuestionType): void => {
    const { warning } = typeChange(field, question, type, fields)
    if (!warning) return applyType(type)
    setTypeWarning(warning)
    setPendingType(type)
  }
  const confirmType = (): void => {
    if (pendingType) applyType(pendingType)
    setPendingType(null)
  }
  const toggleHelp = (shown: boolean): void => {
    setHelpOpen(shown)
    if (!shown && field.help) draft.setFieldHelp(field.id, "")
  }
  const toggleText = (shown: boolean): void => {
    setTextOpen(shown)
    if (!shown && field.texto_inicial) draft.setFieldInitialText(field.id, undefined)
  }
  const clearValidation = (): void => {
    setValidationOpen(false)
    writeQuestion({ settings: { textRule: undefined, textValue: undefined, textMessage: undefined } })
  }
  const toggleValidation = (shown: boolean): void => {
    if (shown) setValidationOpen(true)
    else clearValidation()
  }
  const writeOptions = (options: ResponseOption[], removed?: string): void => {
    if (removed) draft.changeChoices(field.id, { content: withQuestion(field.content, question, { options }) }, [removed])
    else writeQuestion({ options })
  }
  const duplicate = (): void => {
    const created = draft.duplicateField(field.id)
    if (created) onCreated(created)
  }
  const remove = (): void => {
    draft.removeField(field.id)
    onRemoved()
  }

  return (
    <CardFrame
      field={field}
      number={number}
      problems={problems}
      selected={selected}
      handle={handle}
      onSelect={onSelect}
      kind={question.type.id}
      label={question.type.label}
      dialogs={
        <>
          <TemplateFormSettings
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            draft={draft}
            field={field}
            name={field.label.trim()}
            entries={kind === LIST_KIND ? { minEntries: question.attrs?.minEntries, maxEntries: question.attrs?.maxEntries, onChange: (settings) => writeQuestion({ settings }) } : null}
            format={kind === FREE_TEXT_KIND && !question.type.singleLine ? { checked: question.format, onChange: (format) => writeQuestion({ format }) } : null}
          />
          <TemplateRemoveDialog open={removing} onOpenChange={setRemoving} what="la pregunta" name={field.label.trim()} questions={removedWith.length} inDocument={countInDocument([field, ...removedWith], documentQuestions)} onConfirm={remove} />
          <AlertDialog open={pendingType !== null} onOpenChange={(open) => { if (!open) setPendingType(null) }}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Cambiar el tipo de respuesta?</AlertDialogTitle>
                <AlertDialogDescription>{typeWarning}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={confirmType}>Cambiar tipo</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      }
    >
      <div data-card-condition className="empty:hidden">
        <TemplateConditionTag fieldId={field.id} sectionId={section.id} draft={draft} variables={variables} />
      </div>
      <Fold open={!selected} className="[--fold-gap:--spacing(2)]">
      <button
        type="button"
        data-card-summary
        aria-label={`Abrir «${field.label.trim() || question.type.label}»`}
        aria-expanded={false}
        className="flex min-w-0 items-center gap-3 text-left outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onSelect}
      >
        {TypeIcon ? <TypeIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
        <span className={cn("min-w-0 flex-1 truncate font-medium", field.label.trim() === "" && "font-normal text-muted-foreground italic")}>{field.label.trim() || "Sin nombre"}</span>
        <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{question.type.label}</span>
        {question.required && !fixedTable ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Obligatoria</span> : null}
        {problems.length > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-destructive-text">
            <CircleAlert className="size-3.5" aria-hidden="true" />
            {problemCount(problems.length)}
          </span>
        ) : null}
      </button>
      </Fold>
      <Fold open={selected} data-card-editing className="gap-4 [--fold-gap:--spacing(4)]">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <FieldLabel htmlFor={`${id}-name`} required className={FORM_LABEL}>Nombre</FieldLabel>
          <Input
            id={`${id}-name`}
            value={field.label}
            placeholder="Escriba la pregunta"
            maxLength={180}
            autoFocus={autoFocus}
            disabled={!editable}
            required
            aria-invalid={field.label.trim() === "" || undefined}
            className="min-w-0"
            data-card-name
            onChange={(event) => draft.renameField(field.id, event.target.value)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <FieldTitle className={FORM_LABEL}>Tipo de respuesta</FieldTitle>
          <TemplateFormTypeMenu value={question.type} disabled={!editable} onChoose={chooseType} />
        </div>
      </div>

      {helpShown ? (
        <div className="flex min-w-0 flex-col gap-1">
          <FieldLabel htmlFor={`${id}-help`} className={FORM_LABEL}>Descripción</FieldLabel>
          <Input
            id={`${id}-help`}
            value={field.help ?? ""}
            placeholder="Escriba una descripción"
            maxLength={RESPONSE_HELP_LENGTH}
            disabled={!editable}
            aria-invalid={(Boolean(field.help) && field.help!.trim() === "") || undefined}
            className="min-w-0 rounded-none border-0 border-b bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            data-card-help
            onChange={(event) => draft.setFieldHelp(field.id, event.target.value)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-4 not-has-[>:not(:empty)]:hidden" data-card-body>
        {conditionShown ? <TemplateFormConditionBuilder draft={draft} sectionId={section.id} fieldId={field.id} disabled={!editable} asked={ruleAsked} onUnfinished={onRuleUnfinished} /> : null}

        {validationShown ? <TemplateFormTextRule settings={question.attrs ?? {}} disabled={!editable} onChange={(change) => writeQuestion({ settings: change })} onRemove={clearValidation} /> : null}

        {textShown ? (
          <div className="flex min-w-0 flex-col gap-1" data-card-text>
            <div className="flex items-center gap-1">
              <FieldTitle className={FORM_LABEL}>Texto inicial</FieldTitle>
              <InfoTooltip text="Texto de partida que el docente puede modificar en su sílabo" />
            </div>
            <FreeTextEditor
              id={`${id}-text`}
              label="Texto inicial"
              plainPaste
              allowTables={false}
              value={field.texto_inicial ?? null}
              disabled={!editable}
              onValueChange={(text) => draft.setFieldInitialText(field.id, text)}
            />
          </div>
        ) : null}

        {MARKERS[question.type.id] ? (
          <TemplateFormOptions
            value={question.options}
            marker={MARKERS[question.type.id]!}
            disabled={!editable}
            onValueChange={writeOptions}
            shownWith={(option) => dependents([option.const])}
          />
        ) : kind === NUMBER_KIND ? (
          <div className="flex flex-col gap-4">
            <TemplateNumberLimits minValue={question.attrs?.minValue} maxValue={question.attrs?.maxValue} decimals={question.attrs?.decimals === true} disabled={!editable} onChange={(settings) => writeQuestion({ settings })} />
            <Field orientation="horizontal" className="w-fit gap-2">
              <Switch
                id={`${id}-decimals`}
                checked={question.attrs?.decimals === true}
                disabled={!editable}
                data-card-decimals
                onCheckedChange={(decimals) => writeQuestion({ settings: withinDecimals(decimals, question.attrs ?? {}) })}
              />
              <FieldLabel htmlFor={`${id}-decimals`}>Con decimales</FieldLabel>
              <InfoTooltip text="Separador decimal: coma (12,50)" />
            </Field>
          </div>
        ) : gridTable ? (
          <TemplateFormGrid
            table={gridTable}
            label={field.label.trim() || "Tabla"}
            editable={editable}
            onTableChange={(table) => writeQuestion({ settings: { table } })}
            onUndo={() => draft.undo()}
            onRedo={() => draft.redo()}
          />
        ) : kind === SCALE_KIND ? (
          <div className="flex flex-col gap-3" data-card-scale>
            <TemplateScaleSettings values={scaleValues(question)} disabled={!editable} onValueChange={setScale} />
          </div>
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
      <div data-card-footer className="flex flex-wrap items-center justify-end gap-1 border-t pt-3">
        <IconTooltip label="Duplicar">
          <Button type="button" variant="outline" size="icon-sm" aria-label="Duplicar" disabled={!editable} data-card-duplicate onClick={duplicate}>
            <Copy aria-hidden="true" />
          </Button>
        </IconTooltip>
        <IconTooltip label="Eliminar">
          <Button type="button" variant="destructive-outline" size="icon-sm" aria-label="Eliminar" disabled={!editable} data-card-delete onClick={() => setRemoving(true)}>
            <Trash2 aria-hidden="true" />
          </Button>
        </IconTooltip>
        {fixedTable ? null : (
          <Field orientation="horizontal" className="ml-2 w-fit gap-2 border-l pl-3">
            <Switch id={`${id}-required`} checked={question.required} disabled={!editable} data-card-required onCheckedChange={(required) => writeQuestion({ required })} />
            <FieldLabel htmlFor={`${id}-required`}>Obligatoria</FieldLabel>
          </Field>
        )}
        <DropdownMenu>
          <IconTooltip label="Ajustes">
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="icon-sm" aria-label="Ajustes" className="shrink-0" disabled={!editable} data-card-more data-card-settings-open>
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              {fixedTable ? null : <DropdownMenuCheckboxItem checked={helpShown} onCheckedChange={toggleHelp}>Descripción</DropdownMenuCheckboxItem>}
              <DropdownMenuCheckboxItem checked={conditionShown} data-card-condition-toggle onCheckedChange={toggleCondition}>Mostrar solo si…</DropdownMenuCheckboxItem>
              {takesValidation ? <DropdownMenuCheckboxItem checked={validationShown} onCheckedChange={toggleValidation}>Validación de la respuesta</DropdownMenuCheckboxItem> : null}
              {takesText ? <DropdownMenuCheckboxItem checked={textShown} onCheckedChange={toggleText}>Texto inicial</DropdownMenuCheckboxItem> : null}
              {gridTable ? (
                <DropdownMenuCheckboxItem checked={repeatOf(gridTable) !== null} data-table-repeat onCheckedChange={(on) => writeQuestion({ settings: { table: withTableRepeat(gridTable, on) } })}>
                  El docente puede agregar más tablas como esta
                </DropdownMenuCheckboxItem>
              ) : null}
            </DropdownMenuGroup>
            {kind === LIST_KIND ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                    <Settings2 aria-hidden="true" />
                    Más ajustes…
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      </Fold>
    </CardFrame>
  )
}
