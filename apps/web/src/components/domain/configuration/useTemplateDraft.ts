import { useEffect, useEffectEvent, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { checkTemplateDraft, getTemplateAiPermissions, getTemplateDraftImpact, getTemplateForm, importTemplateJson, previewTemplateDraft, saveTemplateDocument, saveTemplateForm } from "@/api/template"
import type { AppliedSectionCode, AppliedTableCode, DesignedTable, TemplateDraftImpact, TemplateDraftPayload, TemplateField, TemplatePayload, TemplatePreset, TemplateSectionPayload } from "@/api/template"
import { locateDraftProblems, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { clone, copyField, draftPayload, inserted, isBlank, moved, NO_TABLES, temporaryId, withTableValues, type DraftSections, type DraftState, type DraftTables } from "@/components/domain/configuration/templateDraftState"
import { apiMessage, uniqueKey } from "@/components/domain/configuration/templateStructure"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { fromEditorDocument } from "@/components/domain/configuration/templateDocumentJson"
import { useStructureHistory } from "@/components/domain/configuration/useStructureHistory"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf, type DocumentLayout, type DocumentStyleDraft } from "@/lib/documentLayout"
import { newResponseId, responseIds, withResponseId, type ConditionSource } from "@/lib/responseConditions"
import { sameData, type PresetDraft, type VariableDrafts } from "@/lib/templateData"
import { toast } from "@/lib/toast"
import { emptyDocument, type FieldFiller } from "@/types/configuration"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

type Template = NonNullable<TemplatePayload["template"]>
type FieldPlace = { section: TemplateSectionPayload; field: TemplateField; index: number }
export type NewField = Partial<Omit<TemplateField, "id" | "key">>

export type TemplateSaveStatus = "unsaved" | "saving" | "saved"
export type TemplateDraftOptions = {
  template: Template
  loadedAt?: number
  locked?: boolean
  onEdit?: () => void
  onRestore?: (kept: { sections: Set<string>; fields: Set<string> }) => void
  onDeselect?: () => void
  onSaved?: () => void
  onDocumentSaved?: (documento: DocumentNode) => void
}

export function useTemplateDraft({ template, loadedAt, locked = false, onEdit, onRestore, onDeselect, onSaved, onDocumentSaved }: TemplateDraftOptions) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sections, setSections] = useState<DraftSections>([])
  const [revision, setRevision] = useState(0)
  const [awaitingReload, setAwaitingReload] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewSections, setPreviewSections] = useState<DraftSections>([])
  const [session, setSession] = useState("")
  const [dirty, setDirty] = useState(false)
  const [title, setTitle] = useState("")
  const [layout, setLayoutDraft] = useState<DocumentLayout>(() => layoutOf(template.layout))
  const [style, setStyleDraft] = useState<DocumentStyleDraft | null>(() => styleDraftOf(templateRuntime().definition?.document))
  const [tables, setTables] = useState<DraftTables>(NO_TABLES)
  const [variables, setVariablesDraft] = useState<VariableDrafts | null>(null)
  const [presets, setPresetsDraft] = useState<PresetDraft[] | null>(null)
  const [documentDraft, setDocumentDraft] = useState<DocumentNode | null>(null)
  const [impact, setImpact] = useState<TemplateDraftImpact | null>(null)
  const [problems, setProblems] = useState<DraftProblem[]>([])
  const [seenTemplate, setSeenTemplate] = useState(template)
  const [seenLoad, setSeenLoad] = useState(loadedAt)

  const baseDefinition = useRef<TemplateDefinitionPayload | null>(null)
  const savedState = useRef("")
  const checkRun = useRef(0)

  if (template !== seenTemplate || loadedAt !== seenLoad) {
    setSeenTemplate(template)
    setSeenLoad(loadedAt)
    if (awaitingReload) {
      setAwaitingReload(false)
      setSections([])
      setRevision((value) => value + 1)
    }
  }

  const shownSections = previewing ? previewSections : !editing && !awaitingReload ? template.sections : sections
  const unsaved = editing && dirty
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
  const showTables = (next: DraftTables): void => {
    const base = baseDefinition.current
    if (!base) return
    setTemplateRuntime({ ...base, blocks: { ...base.blocks, ...Object.fromEntries(Object.entries(next).map(([kind, table]) => [kind, table.definition])) } }, templateRuntime().variables)
  }
  const changeTables = (next: DraftTables): void => {
    setTables(next)
    showTables(next)
  }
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

  const capture = (): DraftState => ({ sections, title, layout, style, tables, variables, presets, document: documentDraft })
  const structure = useStructureHistory<DraftState>({
    capture,
    restore: (state) => {
      update(() => state.sections)
      setTitle(state.title)
      setLayoutDraft(state.layout)
      setStyleDraft(state.style)
      changeTables(state.tables)
      setVariablesDraft(state.variables)
      setPresetsDraft(state.presets)
      setDocumentDraft(state.document ?? null)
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
    setError(null)
    baseDefinition.current = templateRuntime().definition
    changeTables(NO_TABLES)
    setVariablesDraft(null)
    setPresetsDraft(null)
    setDocumentDraft(null)
    setSession(crypto.randomUUID())
    structure.reset()
    savedState.current = JSON.stringify({ sections: nextSections, title: nextTitle, layout: nextLayout, style: nextStyle, tables: NO_TABLES, variables: null, presets: null, document: null } satisfies DraftState)
    setEditing(true)
  }
  const cancel = (): void => {
    setEditing(false)
    setPreviewing(false)
    setProblems([])
    update(() => [])
    changeTables(NO_TABLES)
    setVariablesDraft(null)
    setPresetsDraft(null)
    setDocumentDraft(null)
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
  const setDocument = (value: DocumentNode): void => {
    record("document")
    setDocumentDraft(value)
    touched()
  }
  const setDocumentTitle = (value: string): void => {
    record("document-title")
    setTitle(value)
    touched()
  }

  const readableKeys = async (): Promise<(key: string) => boolean> => {
    const [current, permissions] = await Promise.all([getTemplateForm(template.id), getTemplateAiPermissions(template.id)])
    const inForm = new Map(formQuestions(current?.formulario ?? { secciones: [] }).map(({ question }) => [question.clave, question.ia_puede_leer]))
    const allowed = new Set((permissions?.fields ?? []).filter((field) => field.readable).map((field) => field.key))
    return (key) => inForm.get(key) ?? allowed.has(key)
  }

  const persist = async (body: TemplateDraftPayload): Promise<void> => {
    try {
      await saveTemplateForm(template.id, formFromSections(body.sections, await readableKeys()))
      if (documentDraft) {
        const saved = await saveTemplateDocument(template.id, fromEditorDocument(documentDraft))
        onDocumentSaved?.(saved.documento)
      }
      await importTemplateJson(template.id, body)
      toast.success("Plantilla guardada")
      setAwaitingReload(true)
      structure.reset()
      setEditing(false)
      setPreviewing(false)
      setProblems([])
      onDeselect?.()
      onSaved?.()
    } catch (reason) {
      setError(apiMessage(reason, "No se pudo guardar la plantilla"))
    } finally {
      setBusy(false)
    }
  }
  const save = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    const body = payload()
    let result: TemplateDraftImpact | undefined
    try {
      result = await getTemplateDraftImpact(template.id, body)
    } catch (reason) {
      setBusy(false)
      if (reason instanceof ApiError && reason.status === 422) {
        setError(apiMessage(reason, "No se pudo guardar la plantilla"))
        return
      }
      setImpact({ affected: true, counted: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
      return
    }
    if (result?.affected) {
      setImpact(result)
      setBusy(false)
      return
    }
    await persist(body)
  }
  const confirmImpact = (): void => {
    setImpact(null)
    setBusy(true)
    void persist(payload())
  }
  const dismissImpact = (): void => setImpact(null)

  const togglePreview = async (): Promise<void> => {
    if (previewing) {
      setPreviewing(false)
      return
    }
    if (previewLoading) return
    setPreviewLoading(true)
    setError(null)
    try {
      setPreviewSections((await previewTemplateDraft(template.id, payload())).sheets)
      onDeselect?.()
      setPreviewing(true)
    } catch (reason) {
      setError(apiMessage(reason, "No se pudo armar la vista previa"))
    } finally {
      setPreviewLoading(false)
    }
  }
  const closePreview = (): void => setPreviewing(false)

  const runCheck = async (run: number): Promise<void> => {
    const sent = sections.map((section) => ({ id: section.id, fields: section.fields.map((field) => field.id) }))
    let result: Awaited<ReturnType<typeof checkTemplateDraft>> | undefined
    try {
      result = await checkTemplateDraft(template.id, payload())
    } catch {
      result = undefined
    }
    if (run !== checkRun.current || !result) return
    setProblems(locateDraftProblems(result.problems, sent))
  }
  const checkLater = useEffectEvent((run: number): void => void runCheck(run))
  const check = (): Promise<void> => {
    checkRun.current += 1
    return runCheck(checkRun.current)
  }

  useEffect(() => {
    checkRun.current += 1
    const run = checkRun.current
    if (!editing) return
    const timer = setTimeout(() => checkLater(run), 800)
    return () => clearTimeout(timer)
  }, [revision, title, editing])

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
  const moveSectionTo = (sectionId: string, index: number): void => {
    const position = sections.findIndex((section) => section.id === sectionId)
    const target = position < index ? index - 1 : index
    if (position < 0 || target === position || locked || busy) return
    record()
    update((current) => {
      const next = [...current]
      const [section] = next.splice(position, 1)
      next.splice(target, 0, section!)
      return next
    })
    touched()
  }
  const renameSection = (sectionId: string, value: string): void => {
    record(`section-title:${sectionId}`)
    updateSection(sectionId, (item) => ({ ...item, title: value }))
    touched()
  }
  const duplicateSection = (sectionId: string): string | null => {
    const index = sections.findIndex((section) => section.id === sectionId)
    const section = sections[index]
    if (!section || locked || busy) return null
    record()
    const used = [...usedFieldKeys]
    const responses = new Set(usedResponseIds)
    const copy: TemplateSectionPayload = { ...clone(section), id: temporaryId(), key: uniqueKey(section.key, "seccion", usedSectionKeys), title: `${section.title.trim()} (copia)`, fields: section.fields.map((item) => copyField(item, used, item.label, responses)) }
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
    const created: TemplateField = { id: temporaryId(), key: uniqueKey("", "campo", usedFieldKeys), label: "", quien_llena: "carrera", content: emptyDocument(), ...initial }
    updateSection(sectionId, (section) => ({ ...section, fields: inserted(section.fields, index ?? section.fields.length, created) }))
    touched()
    return created.id
  }
  const moveField = (sectionId: string, index: number, direction: -1 | 1): void => {
    if (!sections.some((section) => section.id === sectionId)) return
    record()
    updateSection(sectionId, (section) => ({ ...section, fields: moved(section.fields, index, direction) }))
    touched()
  }
  const moveFieldTo = (fieldId: string, sectionId: string, index: number): void => {
    const from = sections.find((section) => section.fields.some((field) => field.id === fieldId))
    const to = sections.find((section) => section.id === sectionId)
    if (!from || !to || locked || busy) return
    const position = from.fields.findIndex((field) => field.id === fieldId)
    const target = from === to && position < index ? index - 1 : index
    if (from === to && target === position) return
    record()
    const field = from.fields[position]!
    update((current) => current.map((section) => {
      const fields = section.id === from.id ? section.fields.filter((item) => item.id !== fieldId) : section.fields
      return section.id === to.id ? { ...section, fields: inserted(fields, target, field) } : { ...section, fields }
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
    updateSection(place.section.id, (section) => ({ ...section, fields: inserted(section.fields, place.index + 1, copy) }))
    touched()
    return copy.id
  }
  const removeField = (fieldId: string): void => {
    record()
    update((current) => current.map((section) => ({ ...section, fields: section.fields.filter((field) => field.id !== fieldId) })))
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
    record(value.label !== current.label ? `field-label:${fieldId}` : value.content !== current.content ? `field-content:${fieldId}` : value.help !== current.help ? `field-help:${fieldId}` : undefined)
    updateSection(sectionId, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === fieldId ? value : field)) }))
    touched()
  }
  const patchField = (fieldId: string, changes: Partial<TemplateField>): void => {
    const place = fieldPlace(fieldId)
    if (place) setField(place.section.id, fieldId, { ...place.field, ...changes })
  }
  const renameField = (fieldId: string, label: string): void => patchField(fieldId, { label })
  const setFieldContent = (fieldId: string, content: DocumentNode): void => patchField(fieldId, { content })
  const setFieldHelp = (fieldId: string, help: string): void => patchField(fieldId, { help: help === "" ? undefined : help })
  const setFieldFiller = (fieldId: string, filler: FieldFiller): void => {
    if (filler === "institucional") patchField(fieldId, { quien_llena: filler, teacher_only: undefined })
    else patchField(fieldId, { quien_llena: "carrera", teacher_only: true })
  }
  const setFieldLabelVisible = (fieldId: string, shown: boolean): void => patchField(fieldId, { label_in_document: shown ? undefined : false })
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
  const applyPreset = (fieldId: string, preset: TemplatePreset): void => patchField(fieldId, { quien_llena: preset.quien_llena, teacher_only: preset.teacher_only, content: clone(preset.content) })

  const applyTable = (table: DesignedTable, into: TemplateField | null, replace = false): DocumentNode | null => {
    const place = into ? fieldPlace(into.id) : null
    record()
    changeTables({ ...tables, [table.kind]: { definition: table.definition, design: table.design } })
    let content: DocumentNode | null = null
    if (into) {
      const node: DocumentNode = { type: "documentBlock", attrs: { kind: table.kind, props: {}, value: table.initial } }
      const base = replace ? emptyDocument() : into.content
      const written: DocumentNode = { ...base, content: isBlank(base) ? [node] : [...(base.content ?? []), node] }
      content = written
      if (place) updateSection(place.section.id, (item) => ({ ...item, fields: item.fields.map((field) => (field.id === into.id ? { ...field, content: written } : field)) }))
    } else {
      update((current) => current.map((section) => ({ ...section, fields: section.fields.map((item) => ({ ...item, content: withTableValues(item.content, table.kind, table) })) })))
    }
    touched()
    return content
  }
  const applySectionCode = (key: string, applied: AppliedSectionCode): string[] => {
    const section = sections.find((item) => item.key === key)
    if (!section) return []
    record()
    const ids = new Map(section.fields.map((field) => [field.key, field.id]))
    const teacherKeys = new Set(section.fields.filter((field) => field.teacher_only).map((field) => field.key))
    updateSection(section.id, (item) => ({
      ...item,
      key: applied.key,
      title: applied.title,
      orientation: applied.orientation,
      fields: applied.fields.map((field) => ({
        id: ids.get(field.key) ?? temporaryId(),
        key: field.key,
        label: field.label,
        quien_llena: field.quien_llena,
        ...(teacherKeys.has(field.key) && field.quien_llena !== "institucional" ? { teacher_only: true } : {}),
        content: field.content,
        ...(field.show_if ? { show_if: field.show_if } : {}),
        ...(field.label_in_document === false ? { label_in_document: false as const } : {}),
        ...(field.help ? { help: field.help } : {}),
      })),
    }))
    const kept = new Set(applied.fields.map((field) => ids.get(field.key)).filter(Boolean))
    touched()
    return section.fields.map((field) => field.id).filter((id) => !kept.has(id))
  }
  const applyTableCode = (applied: AppliedTableCode): void => {
    record()
    changeTables({ ...tables, [applied.kind]: { definition: applied.definition, design: null, code: true } })
    const contents = new Map(Array.isArray(applied.fields) ? [] : Object.entries(applied.fields))
    if (contents.size) update((current) => current.map((section) => ({ ...section, fields: section.fields.map((field) => (contents.has(field.key) ? { ...field, content: contents.get(field.key)! } : field)) })))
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
    templateId: template.id, editing, sections, shownSections, title, layout, style, tables, variables, presets, document: documentDraft,
    version, session, dirty: unsaved, status, busy, error, setError, problems, impact,
    previewing, previewLoading, awaitingReload, editable, responseIds: usedResponseIds,
    canUndo: structure.canUndo, canRedo: structure.canRedo, undo, redo,
    start, cancel, payload, check, save, confirmImpact, dismissImpact, togglePreview, closePreview,
    setLayout, setStyle, setDocumentTitle, setDocument,
    addSection, moveSection, moveSectionTo, renameSection, duplicateSection, removeSection,
    savedField, addField, moveField, moveFieldTo, duplicateField, removeField, setField, renameField, setFieldContent, setFieldHelp, setFieldFiller, setFieldLabelVisible, setFieldCondition, claimSource, applyPreset,
    applyTable, applySectionCode, applyTableCode, setVariables, setPresets,
  }
}

export type TemplateDraft = ReturnType<typeof useTemplateDraft>
