import { useMemo, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { saveTemplateDocument, saveTemplateForm } from "@/api/template"
import type { BankImpact } from "@/components/domain/configuration/TemplateBankImpactDialog"
import type { TemplateDraftPayload, TemplateField, TemplatePayload, TemplateSectionPayload } from "@/api/template"
import { draftProblems, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { clone, copyField, isTemporaryId, copyFields, draftPayload, inserted, moved, temporaryId, type DraftSections, type DraftState } from "@/components/domain/configuration/templateDraftState"
import { apiMessage, uniqueKey } from "@/components/domain/configuration/templateStructure"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { useStructureHistory } from "@/components/domain/configuration/useStructureHistory"
import { templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf, type DocumentLayout, type DocumentStyleDraft } from "@/lib/documentLayout"
import { blockEnd, movedBlock, responseOf, shownBy, withoutChoices } from "@/components/domain/configuration/templateFormNesting"
import { newResponseId, responseIds, withResponseId, type ConditionSource } from "@/lib/responseConditions"
import { sameData, type PresetDraft, type VariableDrafts } from "@/lib/templateData"
import { isPurgeCancelled } from "@/lib/purgeNotice"
import { withReplaceConfirmation, type EditedVersion } from "@/lib/replaceNotice"
import { templateKeys } from "@/queries/template"
import { useTemplateGoals } from "@/lib/templateGoals"
import { toast } from "@/lib/toast"
import { emptyDocument, type FieldFiller } from "@/types/configuration"
import type { ConditionTest, RuntimeCondition, RuntimeRule } from "@silabos/shared/lib/conditions"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"

type Template = NonNullable<TemplatePayload["template"]>
type FieldPlace = { section: TemplateSectionPayload; field: TemplateField; index: number }
export type NewField = Partial<Omit<TemplateField, "id" | "key">>

const NO_PROBLEMS: DraftProblem[] = []

export type TemplateSaveStatus = "unsaved" | "saving" | "saved"
export type TemplateDraftOptions = {
  template: Template
  loadedAt?: number
  locked?: boolean
  onEdit?: () => void
  onRestore?: (kept: { sections: Set<string>; fields: Set<string> }) => void
  onDeselect?: () => void
  onSaved?: () => void
  exportDocument?: () => Promise<Blob | null>
  documentKey?: () => string | null
}

const bankImpactOf = (value: unknown): BankImpact[] | null => {
  if (!Array.isArray(value)) return null
  const items = value.filter((item): item is BankImpact => typeof item === "object" && item !== null && typeof (item as BankImpact).field === "string")
  return items.length > 0 ? items : null
}

export function useTemplateDraft({ template, loadedAt, locked = false, onEdit, onRestore, onDeselect, onSaved, exportDocument, documentKey }: TemplateDraftOptions) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bankImpact, setBankImpact] = useState<BankImpact[] | null>(null)
  const [sections, setSections] = useState<DraftSections>([])
  const [revision, setRevision] = useState(0)
  const [awaitingReload, setAwaitingReload] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [session, setSession] = useState("")
  const [dirty, setDirty] = useState(false)
  const [title, setTitle] = useState("")
  const [layout, setLayoutDraft] = useState<DocumentLayout>(() => layoutOf(template.layout))
  const [style, setStyleDraft] = useState<DocumentStyleDraft | null>(() => styleDraftOf(templateRuntime().definition?.document))
  const [variables, setVariablesDraft] = useState<VariableDrafts | null>(null)
  const [presets, setPresetsDraft] = useState<PresetDraft[] | null>(null)
  const [documentChanged, setDocumentChanged] = useState(false)
  const [seenTemplate, setSeenTemplate] = useState(template)
  const [seenLoad, setSeenLoad] = useState(loadedAt)

  const savedState = useRef("")
  const edited = useRef<EditedVersion>({})
  /** Si lo que el editor de Word da por guardado llegó de verdad al servidor. */
  const sheetStored = useRef(true)

  if (template !== seenTemplate || loadedAt !== seenLoad) {
    setSeenTemplate(template)
    setSeenLoad(loadedAt)
    if (awaitingReload) {
      setAwaitingReload(false)
      setSections([])
      setRevision((value) => value + 1)
    }
  }

  const goals = useTemplateGoals()
  const problems = useMemo(() => (editing ? draftProblems(sections) : NO_PROBLEMS), [editing, sections])
  const shownSections = !editing && !awaitingReload ? template.sections : sections
  const unsaved = editing && (dirty || documentChanged)
  const editable = editing && !previewing && !locked && !busy
  const version = `${session}:${revision}`
  const status: TemplateSaveStatus = busy ? "saving" : unsaved ? "unsaved" : "saved"
  const usedSectionKeys = shownSections.map((section) => section.key)
  const usedFieldKeys = shownSections.flatMap((section) => section.fields.map((field) => field.key))
  const usedResponseIds = responseIds(sections.flatMap((section) => section.fields).map((field) => field.content))

  const update = (change: (current: DraftSections) => DraftSections): void => {
    setSections(change)
    setRevision((value) => value + 1)
  }
  const updateSection = (sectionId: string, change: (section: TemplateSectionPayload) => TemplateSectionPayload): void =>
    update((current) => current.map((section) => (section.id === sectionId ? change(section) : section)))
  const touched = (): void => {
    setDirty(true)
    onEdit?.()
  }
  const fieldPlace = (fieldId: string): FieldPlace | null => {
    for (const section of sections) {
      const index = section.fields.findIndex((field) => field.id === fieldId)
      if (index >= 0) return { section, field: section.fields[index]!, index }
    }
    return null
  }
  const savedField = (fieldId: string): TemplateField | null => template.sections.flatMap((section) => section.fields).find((field) => field.id === fieldId) ?? null

  const capture = (): DraftState => ({ sections, title, layout, style, variables, presets })
  const structure = useStructureHistory<DraftState>({
    capture,
    restore: (state) => {
      update(() => state.sections)
      setTitle(state.title)
      setLayoutDraft(state.layout)
      setStyleDraft(state.style)
      setVariablesDraft(state.variables)
      setPresetsDraft(state.presets)
      onRestore?.({ sections: new Set(state.sections.map((section) => section.id)), fields: new Set(state.sections.flatMap((section) => section.fields.map((field) => field.id))) })
      setDirty(JSON.stringify(state) !== savedState.current)
      onEdit?.()
    },
  })
  const record = (group?: string): void => {
    if (editing) structure.record(group)
  }
  const undo = (): void => {
    if (editable) structure.undo()
  }
  const redo = (): void => {
    if (editable) structure.redo()
  }

  const payload = (): TemplateDraftPayload => draftPayload(capture(), template.titleBlock.text)

  const start = (): void => {
    const nextSections = awaitingReload ? sections : clone(template.sections)
    const nextTitle = awaitingReload ? title : template.titleBlock.text
    const nextLayout = awaitingReload ? layout : layoutOf(template.layout)
    const nextStyle = awaitingReload ? style : styleDraftOf(templateRuntime().definition?.document)
    if (!awaitingReload) {
      update(() => nextSections)
      setTitle(nextTitle)
      setLayoutDraft(nextLayout)
      setStyleDraft(nextStyle)
      setDirty(false)
    }
    if (!awaitingReload) edited.current = { version: template.version }
    setError(null)
    setVariablesDraft(null)
    setPresetsDraft(null)
    setSession(crypto.randomUUID())
    structure.reset()
    savedState.current = JSON.stringify({ sections: nextSections, title: nextTitle, layout: nextLayout, style: nextStyle, variables: null, presets: null } satisfies DraftState)
    setEditing(true)
  }
  const cancel = (): void => {
    setEditing(false)
    setPreviewing(false)
    update(() => [])
    setVariablesDraft(null)
    setPresetsDraft(null)
    setDocumentChanged(false)
    sheetStored.current = true
    structure.reset()
    setError(null)
    onDeselect?.()
  }

  const setLayout = (key: keyof DocumentLayout, value: string): void => {
    const number = Number(value)
    if (!Number.isFinite(number)) return
    record()
    setLayoutDraft((current) => ({ ...current, [key]: number }))
    touched()
  }
  const setStyle = (next: DocumentStyleDraft, group: string): void => {
    record(group)
    setStyleDraft(next)
    touched()
  }
  const markDocumentChanged = (): void => {
    setDocumentChanged(true)
    onEdit?.()
  }
  const markDocumentSaving = (): void => {
    sheetStored.current = false
  }
  const markDocumentRestored = (): void => {
    if (sheetStored.current) setDocumentChanged(false)
  }
  const setDocumentTitle = (value: string): void => {
    record("document-title")
    setTitle(value)
    touched()
  }

  const replacing = <T extends { version?: string }>(send: (current: EditedVersion) => Promise<T>): Promise<T> => {
    const attempt = async (current: EditedVersion): Promise<T> => {
      if (current.reemplazar) edited.current = current
      const saved = await send(current)
      edited.current = { version: saved.version }
      return saved
    }
    return edited.current.reemplazar ? attempt(edited.current) : withReplaceConfirmation(edited.current.version, templateKeys.current(), attempt)
  }
  const persist = async (form: TemplateForm, confirmBank: boolean): Promise<boolean> => {
    if (!documentChanged || !exportDocument) {
      await replacing((current) => saveTemplateForm(template.id, form, confirmBank, current))
      return true
    }
    sheetStored.current = false
    const file = await exportDocument()
    if (!file) {
      setError("No se pudo leer el documento de Word. Abra «Editar documento» y vuelva a guardar")
      return false
    }
    const saved = await replacing((current) => saveTemplateDocument(template.id, file, documentKey?.(), form, confirmBank, current))
    sheetStored.current = true
    setDocumentChanged(false)
    for (const aviso of saved.avisos ?? []) toast.warning(aviso)
    return true
  }
  const save = async (confirmBank = false): Promise<void> => {
    setBankImpact(null)
    if (busy) return
    if (problems[0]) {
      setError(problems[0].message)
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (!(await persist(formFromSections(sections), confirmBank))) return
      toast.success("Plantilla guardada")
      setAwaitingReload(true)
      structure.reset()
      setEditing(false)
      setPreviewing(false)
      onDeselect?.()
      onSaved?.()
    } catch (reason) {
      if (isPurgeCancelled(reason)) return
      const impact = reason instanceof ApiError && reason.status === 409 ? bankImpactOf(reason.payload.option_bank) : null
      if (impact !== null) setBankImpact(impact)
      else setError(apiMessage(reason, "No se pudo guardar la plantilla"))
    } finally {
      setBusy(false)
    }
  }

  const togglePreview = (): void => {
    if (!previewing) onDeselect?.()
    setPreviewing(!previewing)
  }
  const closePreview = (): void => setPreviewing(false)

  const addSection = (index?: number): string => {
    const created: TemplateSectionPayload = { id: temporaryId(), key: uniqueKey("nueva seccion", "seccion", usedSectionKeys), title: "Nueva sección", orientation: "portrait", fields: [] }
    record()
    update((current) => inserted(current, index ?? current.length, created))
    touched()
    return created.id
  }
  const moveSection = (index: number, direction: -1 | 1): void => {
    record()
    update((current) => moved(current, index, direction))
    touched()
  }
  const reorderSections = (ids: string[]): void => {
    if (ids.length !== sections.length || ids.some((id) => !sections.some((section) => section.id === id))) return
    record()
    update((current) => ids.map((id) => current.find((section) => section.id === id)!))
    touched()
  }
  const renameSection = (sectionId: string, value: string): void => {
    record(`section-title:${sectionId}`)
    updateSection(sectionId, (item) => ({ ...item, title: value }))
    touched()
  }
  const setSectionDescription = (sectionId: string, value: string | undefined): void => {
    record(`section-description:${sectionId}`)
    updateSection(sectionId, (item) => ({ ...item, description: value }))
    touched()
  }
  const setSectionAiReads = (sectionId: string, reads: boolean): void => {
    record()
    updateSection(sectionId, (item) => ({ ...item, ai_reads: reads }))
    touched()
  }
  const duplicateSection = (sectionId: string): string | null => {
    const index = sections.findIndex((section) => section.id === sectionId)
    const section = sections[index]
    if (!section || locked || busy) return null
    record()
    const used = [...usedFieldKeys]
    const responses = new Set(usedResponseIds)
    const copy: TemplateSectionPayload = { ...clone(section), id: temporaryId(), key: uniqueKey(section.key, "seccion", usedSectionKeys), title: `${section.title.trim()} (copia)`, fields: copyFields(section.fields, used, responses) }
    update((current) => inserted(current, index + 1, copy))
    touched()
    return copy.id
  }
  const removeSection = (sectionId: string): void => {
    record()
    update((current) => current.filter((section) => section.id !== sectionId))
    touched()
  }

  const addField = (sectionId: string, index?: number, initial: NewField = {}): string | null => {
    if (!sections.some((section) => section.id === sectionId)) return null
    record()
    const created: TemplateField = { id: temporaryId(), key: uniqueKey("", "pregunta", usedFieldKeys), label: "", quien_llena: "carrera", content: emptyDocument(), ...initial }
    updateSection(sectionId, (section) => ({ ...section, fields: inserted(section.fields, index ?? section.fields.length, created) }))
    touched()
    return created.id
  }
  const moveField = (sectionId: string, index: number, direction: -1 | 1): void => {
    const section = sections.find((item) => item.id === sectionId)
    const next = section?.fields[index] ? movedBlock(section.fields, index, direction) : null
    if (!next) return
    record()
    updateSection(sectionId, (item) => ({ ...item, fields: next }))
    touched()
  }
  const moveFieldTo = (fieldId: string, sectionId: string, index: number): void => {
    const from = sections.find((section) => section.fields.some((field) => field.id === fieldId))
    const to = sections.find((section) => section.id === sectionId)
    if (!from || !to || locked || busy) return
    const position = from.fields.findIndex((field) => field.id === fieldId)
    const block = from.fields.slice(position, blockEnd(from.fields, position))
    const target = from === to && position < index ? index - block.length : index
    if (from === to && target === position) return
    record()
    update((current) => current.map((section) => {
      const fields = section.id === from.id ? section.fields.filter((item) => !block.some(({ id }) => id === item.id)) : section.fields
      return section.id === to.id ? { ...section, fields: [...fields.slice(0, target), ...block, ...fields.slice(target)] } : { ...section, fields }
    }))
    touched()
  }
  const duplicateField = (fieldId: string): string | null => {
    const place = fieldPlace(fieldId)
    if (!place || locked || busy) return null
    record()
    const used = [...usedFieldKeys]
    const responses = new Set(usedResponseIds)
    const copy = copyField(place.field, used, place.field.label.trim() ? `${place.field.label.trim()} (copia)` : "", responses)
    updateSection(place.section.id, (section) => ({ ...section, fields: inserted(section.fields, blockEnd(section.fields, place.index), copy) }))
    touched()
    return copy.id
  }
  const removeField = (fieldId: string): void => {
    record()
    const removed = new Set([fieldId, ...shownBy(sections.flatMap((section) => section.fields), fieldId).map(({ id }) => id)])
    update((current) => current.map((section) => ({ ...section, fields: section.fields.filter((field) => !removed.has(field.id)) })))
    touched()
  }
  const setField = (sectionId: string, fieldId: string, value: TemplateField): void => {
    const section = sections.find((item) => item.id === sectionId)
    const current = section?.fields.find((item) => item.id === fieldId)
    if (!section || !current) return
    const duplicated = value.key !== current.key && shownSections.some((entry) => entry.fields.some((field) => field.id !== fieldId && field.key === value.key))
    if (duplicated) {
      setError("Esa plantilla ya está en el sílabo")
      return
    }
    record(value.label !== current.label ? `field-label:${fieldId}` : value.content !== current.content ? `field-content:${fieldId}` : value.help !== current.help ? `field-help:${fieldId}` : value.texto_inicial !== current.texto_inicial ? `field-text:${fieldId}` : undefined)
    updateSection(sectionId, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === fieldId ? value : field)) }))
    touched()
  }
  const patchField = (fieldId: string, changes: Partial<TemplateField>): void => {
    const place = fieldPlace(fieldId)
    if (place) setField(place.section.id, fieldId, { ...place.field, ...changes })
  }
  const renameField = (fieldId: string, label: string): void => {
    const place = fieldPlace(fieldId)
    if (!place) return
    const others = usedFieldKeys.filter((key) => key !== place.field.key)
    const followsName = isTemporaryId(place.field.id) && place.field.key === uniqueKey(place.field.label, "pregunta", others)
    patchField(fieldId, { label, ...(followsName ? { key: uniqueKey(label, "pregunta", others) } : {}) })
  }
  const setFieldContent = (fieldId: string, content: DocumentNode): void => patchField(fieldId, { content })
  const setFieldHelp = (fieldId: string, help: string): void => patchField(fieldId, { help: help === "" ? undefined : help })
  const setFieldInitialText = (fieldId: string, text: DocumentNode | undefined): void => patchField(fieldId, { texto_inicial: text })
  const setFieldFiller = (fieldId: string, filler: FieldFiller): void => {
    if (filler === "institucional") patchField(fieldId, { quien_llena: filler, teacher_only: undefined })
    else patchField(fieldId, { quien_llena: "carrera", teacher_only: true })
  }
  const claimSource = (source: ConditionSource): string | null => {
    if (source.id) return source.id
    const section = sections.find((item) => item.fields.some((field) => field.id === source.field))
    if (!section) return null
    const id = newResponseId(usedResponseIds)
    updateSection(section.id, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === source.field ? { ...field, content: withResponseId(field.content, source.index, id) } : field)) }))
    return id
  }
  const setFieldCondition = (fieldId: string, source: ConditionSource | null, choices: string[]): void => {
    const place = fieldPlace(fieldId)
    if (!place) return
    record()
    const response = source ? claimSource(source) : null
    const show_if = response ? { response, options: choices } : null
    updateSection(place.section.id, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === fieldId ? { ...field, show_if } : field)) }))
    touched()
  }
  const setFieldRules = (fieldId: string, union: "y" | "o", rules: Array<{ source: ConditionSource; test: ConditionTest; options?: string[]; value?: string }>): void => {
    const place = fieldPlace(fieldId)
    if (!place) return
    record()
    const written: RuntimeRule[] = []
    for (const { source, test, options, value } of rules) {
      const response = claimSource(source)
      if (response) written.push({ response, test, ...(options ? { options } : {}), ...(value !== undefined ? { value } : {}) })
    }
    const first = written[0]
    const single = written.length === 1 && first?.test === "es" && (first.options?.length ?? 0) > 0
    const show_if: RuntimeCondition | null = !first ? null : single ? { response: first.response, options: first.options! } : { response: first.response, options: first.options ?? [], union, rules: written }
    updateSection(place.section.id, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === fieldId ? { ...field, show_if } : field)) }))
    touched()
  }
  const changeChoices = (fieldId: string, changes: Partial<TemplateField>, dropped: string[]): void => {
    const place = fieldPlace(fieldId)
    if (!place) return
    const response = responseOf(place.field)
    record()
    update((current) => current.map((section) => ({ ...section, fields: section.fields.map((field) => (field.id === fieldId ? { ...field, ...changes } : response ? withoutChoices(field, response, dropped) : field)) })))
    touched()
  }

  const setVariables = (next: VariableDrafts, base: VariableDrafts | null): void => {
    record()
    setVariablesDraft(base && sameData(next, base) ? null : next)
    touched()
  }
  const setPresets = (next: PresetDraft[], saved: PresetDraft[]): void => {
    record()
    setPresetsDraft(sameData(next, saved) ? null : next)
    touched()
  }

  return {
    templateId: template.id, editing, sections, shownSections, title, layout, style, variables, presets, documentChanged,
    version, session, dirty: unsaved, status, busy, error, setError, problems, bankImpact, setBankImpact,
    previewing, awaitingReload, editable, responseIds: usedResponseIds,
    canUndo: structure.canUndo, canRedo: structure.canRedo, undo, redo,
    start, cancel, payload, save, togglePreview, closePreview,
    setLayout, setStyle, setDocumentTitle, markDocumentChanged, markDocumentSaving, markDocumentRestored,
    addSection, moveSection, reorderSections, renameSection, setSectionDescription, setSectionAiReads, duplicateSection, removeSection,
    savedField, addField, moveField, moveFieldTo, duplicateField, removeField, setField, renameField, setFieldContent, setFieldHelp, setFieldInitialText, setFieldFiller, setFieldCondition, setFieldRules, changeChoices, claimSource,
    setVariables, setPresets,
  }
}

export type TemplateDraft = ReturnType<typeof useTemplateDraft>
