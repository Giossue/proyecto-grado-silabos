"use client"

import type { Editor } from "@tiptap/core"
import { ChevronDown, ListChecks, type LucideIcon } from "lucide-react"
import { useEffect, useId, useState, type ReactNode } from "react"
import { Controller, useWatch } from "react-hook-form"
import type { z } from "zod"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { ResponseOptionsEditor } from "@/components/domain/syllabus/ResponseOptionsEditor"
import { TemplateConditionPicker } from "@/components/domain/syllabus/TemplateConditionPicker"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { TemplateScaleSettings, type ScaleSettingName } from "@/components/domain/configuration/TemplateScaleSettings"
import { QUESTION_TYPES } from "@/components/domain/configuration/templateFormModel"
import { useOpened } from "@/composables/useModelOpen"
import { fieldMessage, useSchemaForm } from "@/lib/forms"
import { choiceOf, conditionSourceKey, conditionSources, newResponseId, responseIds, type ConditionChoice, type ConditionSource } from "@/lib/responseConditions"
import {
  DATE_KIND,
  FREE_TEXT_KIND,
  LIST_KIND,
  NUMBER_KIND,
  RESPONSE_DISPLAYS,
  RESPONSE_HELP_LENGTH,
  RESPONSE_NODE,
  RESPONSE_NUMBER_FORMATS,
  SCALE_KIND,
  SHORT_TEXT_LABEL,
  TIME_KIND,
  emptyResponse,
  responseAttrs,
  responseFormat,
  responseHasOptions,
  responseKindOptions,
  responseScale,
  responseSettingNames,
  type ResponseAttrs,
  type ResponseDisplay,
  type ResponseOption,
} from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { responseToolSchema, type ResponseToolValuesInput } from "@silabos/shared/schemas/template"

type TemplateResponseToolProps = {
  editor?: Editor | null
  allowed?: boolean
  disabled?: boolean
  label?: string
  icon?: LucideIcon
  hint?: string
  optionsHint?: string
  current?: ResponseAttrs | null
  /** Only Administración: «Más opciones» and «Insertar». Without it, every change is written at once. */
  advanced?: boolean
  sources?: ConditionSource[] | null
  usedIds?: string[]
  claimSource?: ((source: ConditionSource) => string | null) | null
  onInsert?: (node: DocumentNode) => void
  /** Live and without an editor: the marked type was unmarked. */
  onRemove?: () => void
  variant?: "ribbon" | "card"
}

const NO_CONDITION: ConditionChoice = { source: "", options: [] }

const fresh = (kind: string): ResponseToolValuesInput => ({
  kind,
  options: [],
  required: true,
  help: "",
  minChoices: "",
  maxChoices: "",
  display: "lista",
  scaleMin: "1",
  scaleMax: "5",
  minLabel: "",
  maxLabel: "",
  singleLine: false,
  numberFormat: "numero",
  condition: NO_CONDITION,
})

const fromAttrs = (attrs: ResponseAttrs, condition: ConditionChoice): ResponseToolValuesInput => ({
  kind: attrs.kind,
  options: attrs.options ?? [],
  required: attrs.required !== false,
  help: attrs.help ?? "",
  minChoices: attrs.minChoices ? String(attrs.minChoices) : "",
  maxChoices: attrs.maxChoices ? String(attrs.maxChoices) : "",
  display: attrs.display ?? "lista",
  scaleMin: String(responseScale(attrs).min),
  scaleMax: String(responseScale(attrs).max),
  minLabel: responseScale(attrs).minLabel,
  maxLabel: responseScale(attrs).maxLabel,
  singleLine: attrs.singleLine === true,
  numberFormat: attrs.numberFormat ?? "numero",
  condition,
})

const SHORT_TEXT = "corta"
const KINDS = responseKindOptions.filter((item) => item.kind !== LIST_KIND).flatMap((item) => [{ value: item.kind, label: item.label }, ...(item.kind === FREE_TEXT_KIND ? [{ value: SHORT_TEXT, label: SHORT_TEXT_LABEL }] : [])])
const SINGLE_CHOICE = "una"
/** Live (the gear of a field) offers only what it offered before; a space of another type keeps its own. */
const NOT_LIVE = [SHORT_TEXT, SINGLE_CHOICE, SCALE_KIND, DATE_KIND, TIME_KIND, NUMBER_KIND]
const KEPT_OPEN = [SCALE_KIND, NUMBER_KIND]
const choiceOfKind = (kind: string, singleLine: boolean | undefined): string => (kind === FREE_TEXT_KIND && singleLine ? SHORT_TEXT : kind)
const CARD_KINDS = QUESTION_TYPES.filter((type) => type.kind && type.kind !== LIST_KIND)
const CARD_CHOICES = CARD_KINDS.map((type) => ({ value: type.id, label: type.label }))
const cardChoiceOf = (kind: string, singleLine: boolean | undefined, display: string | undefined): string =>
  CARD_KINDS.find((type) => type.kind === kind && (!type.display || type.display === (display ?? "lista")) && Boolean(type.singleLine) === Boolean(singleLine))?.id ?? ""
const NUMBER_FORMATS = RESPONSE_NUMBER_FORMATS.map((item) => ({ value: item.value, label: item.label }))
const DISPLAYS = RESPONSE_DISPLAYS.map((item) => ({ value: item.value, label: item.label }))
const NO_IDS: string[] = []
const CELL_NEEDED = "Haga clic en una celda vacía de la tabla y vuelva a elegir el tipo de respuesta"
const FORMAT_HINT = "Encendido: el docente escribe con negrita, cursiva y listas. Apagado: un cuadro de texto simple"
const PLAIN_BESIDE = "Va sin formato porque está junto a otro texto"
const PLAIN_IN_CELL = "Va sin formato porque está en una celda de tabla"
const PLAIN_CONDITIONED = "Va sin formato porque tiene «Mostrar solo si»"

const hasTable = (editor: Editor): boolean => {
  let found = false
  editor.state.doc.descendants((node) => {
    if (node.type.name === "table") found = true
    return !found
  })
  return found
}

const inEmptyCell = (editor: Editor): boolean => {
  const { $from, empty } = editor.state.selection
  if (!empty) return false
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === "tableHeader") return false
    if (node.type.name !== "tableCell") continue
    return Array.from({ length: node.childCount }, (_, index) => node.child(index)).every((child) => child.type.name === "paragraph" && child.content.size === 0)
  }
  return false
}

const withinCell = (editor: Editor): boolean => {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    if (["tableCell", "tableHeader"].includes($from.node(depth).type.name)) return true
  }
  return false
}

const plainPlacement = (editor: Editor | null | undefined): string | null => {
  if (!editor || editor.isDestroyed) return null
  if (withinCell(editor)) return PLAIN_IN_CELL
  const { doc, selection } = editor.state
  let alone = true
  doc.forEach((block) => {
    if (block.type.name !== "paragraph") alone = false
  })
  doc.descendants((node, position) => {
    if (node.isInline && !(position >= selection.from && position + node.nodeSize <= selection.to)) alone = false
    return alone
  })
  return alone ? null : PLAIN_BESIDE
}

function Hinted({ label, children }: { label: string | null; children: ReactNode }) {
  return label === null ? children : <MenuTooltip label={label}>{children}</MenuTooltip>
}

export function TemplateResponseTool({
  editor,
  allowed = true,
  disabled = false,
  label = "Tipo de respuesta",
  icon: Icon = ListChecks,
  hint = "Quien llena el campo solo responde: no cambia el tipo ni las opciones",
  optionsHint = "Escriba las opciones que podrá elegir el docente",
  current = null,
  advanced = true,
  sources = null,
  usedIds = NO_IDS,
  claimSource = null,
  onInsert,
  onRemove,
  variant = "ribbon",
}: TemplateResponseToolProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [more, setMore] = useState(false)
  const [editing, setEditing] = useState(false)
  const [logicId, setLogicId] = useState<string | undefined>(undefined)
  const [placedAt, setPlacedAt] = useState<number | null>(null)
  const [openedKind, setOpenedKind] = useState("")
  const [cellNeeded, setCellNeeded] = useState(false)
  const [format, setFormat] = useState(true)
  const [placement, setPlacement] = useState<string | null>(null)
  const [keptCondition, setKeptCondition] = useState(false)
  const live = !advanced
  const card = variant === "card"
  const [allSources, setAllSources] = useState<ConditionSource[]>([])

  const showsCondition = sources !== null
  const schema = responseToolSchema({ fixed: false, conditional: showsCondition, current })
  const form = useSchemaForm(schema, {
    defaultValues: fresh(responseKindOptions[0]!.kind),
    mode: "onChange",
    reValidateMode: "onChange",
    keepPeriods: true,
  })
  const values = useWatch({ control: form.control })
  const kind = values.kind ?? responseKindOptions[0]!.kind
  const options = (values.options ?? []) as ResponseOption[]
  const errors = form.formState.errors
  const settingsError = fieldMessage(errors, "settings") ?? ""
  const conditionError = fieldMessage(errors, "condition") ?? ""
  const optionsError = fieldMessage(errors, "options") ?? ""

  useEffect(() => {
    void form.trigger()
  }, [form, values, current, showsCondition])

  const standalone = editor === undefined
  // Live, a field closed by «Texto libre» takes no typing, but its type can still be changed here.
  const ready = !disabled && allowed && (standalone || (editor !== null && editor !== undefined && !editor.isDestroyed && (live || editor.isEditable)))
  const tooltip = allowed ? label : `${label}: no va en campos de texto fijo`
  const settingNames = responseSettingNames(kind)
  const conditioned = showsCondition ? Boolean(values.condition?.source) : keptCondition
  const plainReason = placement ?? (conditioned ? PLAIN_CONDITIONED : null)
  const formatted = plainReason === null && format

  const selected = (): ResponseAttrs | null => {
    const node = (editor?.state.selection as { node?: { type: { name: string }; attrs: Record<string, unknown> } } | undefined)?.node
    return node?.type.name === RESPONSE_NODE ? responseAttrs({ type: RESPONSE_NODE, attrs: node.attrs as never }) : null
  }
  const anchor = (): number => (editor?.state.selection as { from: number } | undefined)?.from ?? 0
  /** Live, the field holds a single space: the selected one or the only one, wherever the cursor is. */
  const fieldSpace = (): { at: number; attrs: ResponseAttrs } | null => {
    if (!live || !editor || editor.isDestroyed) return null
    let at = selected() ? anchor() : -1
    if (at < 0) {
      editor.state.doc.descendants((node, position) => {
        if (at < 0 && node.type.name === RESPONSE_NODE) at = position
      })
    }
    const node = at < 0 ? null : editor.state.doc.nodeAt(at)
    return node ? { at, attrs: responseAttrs({ type: RESPONSE_NODE, attrs: node.attrs as never }) } : null
  }
  const ownSources = (): ConditionSource[] => {
    if (!editor || editor.isDestroyed) return []
    let before = 0
    editor.state.doc.nodesBetween(0, Math.min(anchor(), editor.state.doc.content.size), (node, position) => {
      if (node.type.name === RESPONSE_NODE && position < anchor()) before += 1
    })
    return conditionSources([{ id: "campo", label: "Este campo", content: editor.getJSON() as DocumentNode }]).filter((source) => source.index < before)
  }

  useOpened(open, () => {
    const space = current ? null : fieldSpace()
    const attrs = current ?? space?.attrs ?? selected()
    const found = sources === null ? [] : [...sources, ...ownSources()]
    const condition = choiceOf(attrs?.showIf, found)
    setEditing(attrs !== null)
    // Live: a new space starts with no type chosen, because choosing one is what places it.
    form.reset(attrs ? fromAttrs({ ...attrs, kind: attrs.kind || form.getValues("kind") }, condition) : { ...fresh(live ? "" : form.getValues("kind")), condition })
    setPlacedAt(space?.at ?? null)
    setOpenedKind(attrs ? choiceOfKind(attrs.kind, attrs.singleLine) : "")
    setLogicId(attrs?.id)
    setCellNeeded(false)
    const where = plainPlacement(editor)
    setPlacement(where)
    setKeptCondition(Boolean(attrs?.showIf))
    setFormat(attrs ? responseFormat(attrs, where === null) : true)
    setAllSources(found)
    setMore(Boolean(attrs?.showIf))
  })

  const claim = (source: ConditionSource): string | null => {
    if (source.id) return source.id
    const assigned = newResponseId([...usedIds, ...responseIds([editor?.getJSON() as DocumentNode])])
    if (source.field !== "campo") return claimSource?.(source) ?? null
    const target = editor!
    let index = -1
    let at = -1
    target.state.doc.descendants((node, position) => {
      if (node.type.name !== RESPONSE_NODE) return
      index += 1
      if (index === source.index) at = position
    })
    if (at < 0) return null
    target.view.dispatch(target.state.tr.setNodeMarkup(at, undefined, { ...target.state.doc.nodeAt(at)!.attrs, id: assigned }))
    return assigned
  }

  const nodeFor = ({ kind: chosenKind, options: chosen, settings, condition }: z.output<typeof schema>): DocumentNode => {
    const logic: { id?: string; showIf?: { response: string; options: string[] } } = {}
    if (showsCondition) {
      const used = [...usedIds, ...responseIds([editor?.getJSON() as DocumentNode])].filter((item) => item !== logicId)
      if (responseHasOptions(chosenKind)) logic.id = logicId ?? newResponseId(used)
      else if (logicId) logic.id = logicId
      const source = allSources.find((item) => conditionSourceKey(item) === condition.source)
      const response = source ? claim(source) : null
      if (source && response) logic.showIf = { response, options: condition.options }
    } else {
      if (logicId) logic.id = logicId
      const showIf = current?.showIf ?? selected()?.showIf
      if (showIf) logic.showIf = showIf
    }
    return emptyResponse(chosenKind, chosen, advanced && chosenKind === FREE_TEXT_KIND && !settings.singleLine ? { ...settings, format: formatted } : settings, logic)
  }

  const insert = form.handleSubmit((parsed) => {
    if (!ready) return
    const node = nodeFor(parsed)
    if (standalone) onInsert?.(node)
    else editor!.chain().focus().insertContent(node).run()
    form.reset({ ...fresh(parsed.kind), condition: parsed.condition })
    setOpen(false)
  })

  // Without focusing the editor, which would close the popover; later changes rewrite the same node.
  const writeInPlace = (node: DocumentNode): void => {
    if (standalone) {
      onInsert?.(node)
      return
    }
    const target = editor!
    if (responseAttrs(node).kind === FREE_TEXT_KIND && !hasTable(target)) {
      target.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [node] }] })
      return
    }
    if (placedSpace() !== null) {
      target.view.dispatch(target.state.tr.setNodeMarkup(placedAt!, undefined, node.attrs))
      return
    }
    target.commands.insertContent(node)
    setPlacedAt(target.state.selection.from - 1)
  }

  const placedSpace = (): number | null => (placedAt !== null && editor?.state.doc.nodeAt(placedAt)?.type.name === RESPONSE_NODE ? placedAt : null)

  const misplaced = (): boolean => Boolean(live && editor && !editor.isDestroyed && placedSpace() === null && hasTable(editor) && !inEmptyCell(editor))

  /** Unmarking the type removes the space; the text around it stays. */
  const clear = (): void => {
    if (standalone) {
      if (ready) onRemove?.()
      return
    }
    const at = placedSpace()
    if (ready && at !== null) editor!.view.dispatch(editor!.state.tr.delete(at, at + 1))
    setPlacedAt(null)
  }

  /** Writes the space as it is now. A template response stays as it was while the change is not valid. */
  const apply = (chosenKind: string, chosen: ResponseOption[]): void => {
    const parsed = schema.safeParse({ ...form.getValues(), kind: chosenKind, options: chosen })
    if (!ready || !parsed.success) return
    writeInPlace(nodeFor(parsed.data))
    // Close when nothing is left to write here.
    if (!responseHasOptions(chosenKind) && !KEPT_OPEN.includes(chosenKind)) setOpen(false)
  }

  const setScale = (name: ScaleSettingName, value: string): void => {
    form.setValue(name, value, { shouldDirty: true, shouldValidate: true })
    if (live) apply(kind, options)
  }

  return (
    <Hinted label={card ? null : tooltip}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {card ? (
            <Button type="button" variant="ghost" size="sm" disabled={!ready} data-response-trigger onMouseDown={(event) => event.preventDefault()}>
              <Icon data-icon="inline-start" aria-hidden="true" />
              {label}
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={!ready} onMouseDown={(event) => event.preventDefault()}>
              <Icon aria-hidden="true" />
            </Button>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="max-h-(--overlay-max-height) w-96 overflow-y-auto">
          <form noValidate onSubmit={(event) => (live ? event.preventDefault() : void insert(event))}>
            <FieldGroup>
              <Field>
                <FieldLabel>Tipo de respuesta</FieldLabel>
                <Controller
                  control={form.control}
                  name="kind"
                  render={({ field }) => (
                    <ChoiceGroup
                      value={card ? cardChoiceOf(field.value, values.singleLine, values.display) : choiceOfKind(field.value, values.singleLine)}
                      label="Tipo de respuesta"
                      options={card ? CARD_CHOICES : live ? KINDS.filter((item) => !NOT_LIVE.includes(item.value) || openedKind === item.value) : KINDS}
                      clearable={live}
                      onValueChange={(next) => {
                        if (card) {
                          const type = CARD_KINDS.find((item) => item.id === next)
                          if (!type?.kind) return
                          form.setValue("singleLine", type.singleLine === true)
                          if (type.display) form.setValue("display", type.display)
                          field.onChange(type.kind)
                          return
                        }
                        const blocked = next !== "" && misplaced()
                        setCellNeeded(blocked)
                        if (blocked) return
                        const chosenKind = next === SHORT_TEXT ? FREE_TEXT_KIND : next
                        form.setValue("singleLine", next === SHORT_TEXT)
                        field.onChange(chosenKind)
                        if (!live) return
                        if (next === "") clear()
                        else apply(chosenKind, options)
                      }}
                    />
                  )}
                />
                {cellNeeded ? <FieldError data-response-cell-error>{CELL_NEEDED}</FieldError> : null}
                {hint ? <FieldDescription>{hint}</FieldDescription> : null}
              </Field>
              {advanced && kind === FREE_TEXT_KIND && !values.singleLine ? (
                <Field orientation="horizontal">
                  <Switch id={`${id}-format`} checked={formatted} disabled={plainReason !== null} data-response-format onCheckedChange={setFormat} />
                  <FieldContent>
                    <FieldLabel htmlFor={`${id}-format`}>Con formato</FieldLabel>
                    <FieldDescription data-response-format-hint>{plainReason ?? FORMAT_HINT}</FieldDescription>
                  </FieldContent>
                </Field>
              ) : null}
              {settingNames.includes("scaleMin") ? (
                <TemplateScaleSettings
                  values={{ scaleMin: values.scaleMin ?? "1", scaleMax: values.scaleMax ?? "5", minLabel: values.minLabel ?? "", maxLabel: values.maxLabel ?? "" }}
                  onValueChange={setScale}
                />
              ) : null}
              {settingNames.includes("numberFormat") ? (
                <Field>
                  <FieldLabel htmlFor={`${id}-number-format`}>Formato</FieldLabel>
                  <NativeSelect id={`${id}-number-format`} {...form.register("numberFormat", { onChange: () => live && apply(kind, options) })} data-response-number-format>
                    {NUMBER_FORMATS.map((format) => (
                      <NativeSelectOption key={format.value} value={format.value}>
                        {format.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              ) : null}
              {responseHasOptions(kind) ? (
                <Field>
                  <FieldLabel>Opciones</FieldLabel>
                  <Controller
                    control={form.control}
                    name="options"
                    render={({ field }) => (
                      <ResponseOptionsEditor
                        value={field.value}
                        onValueChange={(next) => {
                          field.onChange(next)
                          if (live) apply(kind, next)
                        }}
                      />
                    )}
                  />
                  {(live || card) && optionsError ? <FieldError data-response-options-error>{optionsError}</FieldError> : null}
                  <FieldDescription>{optionsHint}</FieldDescription>
                </Field>
              ) : null}
              {advanced ? (
                <Collapsible open={more} onOpenChange={setMore}>
                  <CollapsibleTrigger asChild>
                    <Button type="button" variant="ghost" size="sm" className="w-fit" data-response-more>
                      Más opciones
                      <ChevronDown data-icon="inline-end" aria-hidden="true" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <FieldGroup className="pt-3">
                      <Field orientation="horizontal">
                        <FieldLabel htmlFor={`${id}-required`}>Obligatoria</FieldLabel>
                        <Controller
                          control={form.control}
                          name="required"
                          render={({ field }) => <Switch id={`${id}-required`} checked={field.value} data-response-required onCheckedChange={field.onChange} />}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`${id}-help`}>Ayuda</FieldLabel>
                        <Input
                          id={`${id}-help`}
                          {...form.register("help")}
                          maxLength={RESPONSE_HELP_LENGTH}
                          autoComplete="off"
                          placeholder="Se muestra debajo de la respuesta"
                          data-response-help
                        />
                      </Field>
                      {settingNames.includes("display") && !card ? (
                        <Field>
                          <FieldLabel>Cómo se muestra</FieldLabel>
                          <Controller
                            control={form.control}
                            name="display"
                            render={({ field }) => <ChoiceGroup value={field.value} label="Cómo se muestra" options={DISPLAYS} onValueChange={(value) => field.onChange(value as ResponseDisplay)} />}
                          />
                        </Field>
                      ) : null}
                      {settingNames.includes("minChoices") ? (
                        <div className="grid grid-cols-2 gap-2">
                          <Field>
                            <FieldLabel htmlFor={`${id}-min`}>Elegir al menos</FieldLabel>
                            <Input
                              id={`${id}-min`}
                              {...form.register("minChoices")}
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="1"
                              data-response-min
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`${id}-max`}>Como máximo</FieldLabel>
                            <Input
                              id={`${id}-max`}
                              {...form.register("maxChoices")}
                              inputMode="numeric"
                              autoComplete="off"
                              placeholder="Todas"
                              data-response-max
                            />
                          </Field>
                        </div>
                      ) : null}
                    </FieldGroup>
                  </CollapsibleContent>
                </Collapsible>
              ) : null}
              {showsCondition && more ? (
                <Controller
                  control={form.control}
                  name="condition"
                  render={({ field }) => <TemplateConditionPicker value={field.value} sources={allSources} hint="Si queda oculta, se oculta toda su línea" onValueChange={field.onChange} />}
                />
              ) : null}
              {settingsError ? <FieldError data-response-settings-error>{settingsError}</FieldError> : null}
              {conditionError ? <FieldError data-response-condition-error>{conditionError}</FieldError> : null}
              {live ? null : (
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm" className="w-fit" disabled={!card && Boolean(optionsError || settingsError || conditionError)} data-response-insert>
                    {editing ? "Guardar cambios" : "Insertar"}
                  </Button>
                </div>
              )}
            </FieldGroup>
          </form>
        </PopoverContent>
      </Popover>
    </Hinted>
  )
}
