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
import { NEW_RULE, TemplateFormRule } from "@/components/domain/configuration/TemplateFormRule"
import { TemplateFormShown } from "@/components/domain/configuration/TemplateFormShown"
import { TemplateFormTypeMenu } from "@/components/domain/configuration/TemplateFormTypeMenu"
import { TemplateRemoveDialog } from "@/components/domain/configuration/TemplateRemoveDialog"
import { TemplateScaleSettings, type ScaleSettingName } from "@/components/domain/configuration/TemplateScaleSettings"
import { shownBy, shownWith } from "@/components/domain/configuration/templateFormNesting"
import { questionName, quotedNames } from "@/components/domain/configuration/templateConditionSources"
import { problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { typeChange } from "@/components/domain/configuration/templateTypeChange"
import { cardLabel, cardOf, withQuestion, YES_NO, type Question, type QuestionChange, type QuestionType } from "@/components/domain/configuration/templateFormModel"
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
} from "@silabos/shared/lib/responseKinds"
import { repeatOf, tableResponses } from "@silabos/shared/lib/responseTable"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import type { SystemRule } from "@silabos/shared/schemas/templateForm"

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
}

const MARKERS: Record<string, OptionMarker> = { opciones: "radio", casillas: "check", desplegable: "radio" }
const SCALE_NUMBERS: ScaleSettingName[] = ["scaleMin", "scaleMax"]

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
          "relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-lg rounded-tl-none border bg-card p-4 shadow-xs sm:p-6",
          selected && "border-l-primary before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary",
          problems.length > 0 && "ring-1 ring-destructive/60",
        )}
      >
        {children}
      </article>
      {dialogs}
    </div>
  )
}

function EarlierCard({ draft, field, onRemoved, ...frame }: TemplateFormCardProps) {
  const card = cardOf(field)
  const [removing, setRemoving] = useState(false)
  const remove = (): void => {
    draft.removeField(field.id)
    onRemoved()
  }

  return (
    <CardFrame {...frame} field={field} kind={card.kind} label={cardLabel(card)} dialogs={<TemplateRemoveDialog open={removing} onOpenChange={setRemoving} what="la pregunta" name={field.label.trim()} onConfirm={remove} />}>
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-medium break-words">{field.label.trim() || "Sin nombre"}</p>
          <p className="text-sm text-muted-foreground">Es del formato anterior. Elimínela y créela de nuevo</p>
        </div>
        <Button type="button" variant="outline" size="sm" className="self-start sm:self-center" disabled={!draft.editable} data-card-remove onClick={() => setRemoving(true)}>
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

function QuestionCard({ draft, section, field, number, problems, selected, autoFocus, handle, variables, question, onSelect, onCreated, onRemoved }: TemplateFormCardProps & { question: Question }) {
  const id = useId()
  const [helpOpen, setHelpOpen] = useState(false)
  const [textOpen, setTextOpen] = useState(false)
  const [pendingType, setPendingType] = useState<QuestionType | null>(null)
  const [typeWarning, setTypeWarning] = useState("")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [askingRule, setAskingRule] = useState(false)
  const [ruleLoses, setRuleLoses] = useState<string[]>([])
  const kind = question.type.kind
  const gridTable = kind === TABLE_KIND ? (question.attrs?.table ?? null) : null
  const editable = draft.editable
  const fixedTable = gridTable !== null && tableResponses(gridTable).length === 0
  const helpShown = !fixedTable && (helpOpen || Boolean(field.help))
  const takesRule = question.type.id === "opciones"
  const rule = takesRule ? field.segun : undefined
  const takesText = question.type.id === "parrafo"
  const textShown = takesText && (textOpen || Boolean(field.texto_inicial))
  const fields = draft.sections.flatMap((item) => item.fields)
  const dependents = (options: string[]): string[] => shownWith(fields, field, options).map(questionName)
  const ruleDropped = question.options.length === 2 ? [] : question.options.map((option) => option.const).filter((option) => !YES_NO.some((yes) => yes.const === option))
  const ruleDependents = takesRule && !rule ? dependents(ruleDropped) : []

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
  const shows = (option: ResponseOption | undefined): ReactNode => (option ? <TemplateFormShown draft={draft} sectionId={section.id} field={field} option={option} onCreated={onCreated} /> : null)
  const setRule = (next: SystemRule | undefined): void => draft.setFieldRule(field.id, next, next && question.options.length !== 2 ? withQuestion(field.content, question, { options: YES_NO }) : undefined)
  const toggleRule = (on: boolean): void => {
    if (!on || !ruleDependents.length) return setRule(on ? NEW_RULE : undefined)
    setRuleLoses(ruleDependents)
    setAskingRule(true)
  }
  const confirmRule = (): void => {
    setAskingRule(false)
    draft.changeChoices(field.id, { segun: NEW_RULE, content: withQuestion(field.content, question, { options: YES_NO }) }, ruleDropped)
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
          <TemplateRemoveDialog open={removing} onOpenChange={setRemoving} what="la pregunta" name={field.label.trim()} questions={shownBy(draft.sections.flatMap((item) => item.fields), field.id).length} onConfirm={remove} />
          <AlertDialog open={askingRule} onOpenChange={setAskingRule}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Responde el sistema?</AlertDialogTitle>
                <AlertDialogDescription>{`Quedan solo dos casos: se cumple o no se cumple. ${quotedNames(ruleLoses)} ${ruleLoses.length > 1 ? "se muestran" : "se muestra"} con una opción que se quitará y ${ruleLoses.length > 1 ? "dejarán" : "dejará"} de depender de ella. Puede deshacerlo con Ctrl+Z.`}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={confirmRule}>Responde el sistema</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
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
        <DropdownMenu>
          <IconTooltip label="Ajustes">
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Ajustes" className="shrink-0 self-start sm:mb-0.5 sm:self-end" disabled={!editable} data-card-more data-card-settings-open>
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              {takesRule ? (
                <DropdownMenuCheckboxItem checked={rule !== undefined} data-card-system onCheckedChange={toggleRule}>
                  Responde el sistema
                </DropdownMenuCheckboxItem>
              ) : null}
              {rule || fixedTable ? null : (
                <>
                  <DropdownMenuCheckboxItem checked={question.required} data-card-required onCheckedChange={(required) => writeQuestion({ required })}>
                    Obligatoria
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem checked={helpShown} onCheckedChange={toggleHelp}>Ayuda para el docente</DropdownMenuCheckboxItem>
                </>
              )}
              {takesText ? <DropdownMenuCheckboxItem checked={textShown} onCheckedChange={toggleText}>Texto inicial</DropdownMenuCheckboxItem> : null}
              {gridTable ? (
                <DropdownMenuCheckboxItem checked={repeatOf(gridTable) !== null} data-table-repeat onCheckedChange={(on) => writeQuestion({ settings: { table: withTableRepeat(gridTable, on) } })}>
                  El docente puede agregar más tablas como esta
                </DropdownMenuCheckboxItem>
              ) : null}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {kind === LIST_KIND ? (
                <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                  <Settings2 aria-hidden="true" />
                  Más ajustes…
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={duplicate}>
                <Copy aria-hidden="true" />
                Duplicar
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
                <Trash2 aria-hidden="true" />
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex min-w-0 flex-col gap-4 not-has-[>:not(:empty)]:hidden" data-card-body>
        {helpShown ? (
          <div className="flex min-w-0 flex-col gap-1">
            <FieldLabel htmlFor={`${id}-help`} required className={FORM_LABEL}>Ayuda para el docente</FieldLabel>
            <Input
              id={`${id}-help`}
              value={field.help ?? ""}
              placeholder="Escriba la ayuda para el docente"
              maxLength={RESPONSE_HELP_LENGTH}
              disabled={!editable}
              required
              aria-invalid={(field.help ?? "").trim() === "" || undefined}
              className="min-w-0"
              data-card-help
              onChange={(event) => draft.setFieldHelp(field.id, event.target.value)}
            />
          </div>
        ) : null}

        {textShown ? (
          <div className="flex min-w-0 flex-col gap-1" data-card-text>
            <div className="flex items-center gap-1">
              <FieldTitle className={FORM_LABEL}>Texto inicial</FieldTitle>
              <InfoTooltip text="El docente empieza con este texto y lo cambia solo en su sílabo" />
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

        {rule ? <TemplateFormRule value={rule} variables={variables} disabled={!editable} onValueChange={setRule} met={shows(question.options[0])} unmet={shows(question.options[1])} /> : null}

        {rule ? null : MARKERS[question.type.id] ? (
          <TemplateFormOptions
            value={question.options}
            marker={MARKERS[question.type.id]!}
            disabled={!editable}
            onValueChange={writeOptions}
            below={takesRule ? shows : undefined}
            shownWith={(option) => dependents([option.const])}
          />
        ) : kind === NUMBER_KIND ? (
          <Field orientation="horizontal" className="w-fit gap-2">
            <Switch
              id={`${id}-decimals`}
              checked={question.attrs?.decimals === true}
              disabled={!editable}
              data-card-decimals
              onCheckedChange={(decimals) => writeQuestion({ settings: { decimals } })}
            />
            <FieldLabel htmlFor={`${id}-decimals`}>Con decimales</FieldLabel>
            <InfoTooltip text="Se escriben con coma, como 12,50" />
          </Field>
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
    </CardFrame>
  )
}
