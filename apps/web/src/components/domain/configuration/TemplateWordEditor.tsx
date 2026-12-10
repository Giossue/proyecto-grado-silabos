"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import type { Plugin } from "@tiptap/pm/state"
import SuperDocTemplateBuilder, { type SuperDocTemplateBuilderHandle, type ToolbarConfig } from "@superdoc-dev/template-builder"
import "superdoc/style.layered.css"
import { WordFieldMenu } from "@/components/domain/configuration/TemplateWordFields"
import { FACULTY_LOGO, PAGE_BREAK, translateWordTree, WIDE_SHEET, WORD_TOOLBAR_GROUPS, WORD_TOOLBAR_ID, WORD_TOOLBAR_TEXTS, type WordField } from "@/components/domain/configuration/templateWordFields"
import { breakPage, isWideSheet, pageBreakKey, repeatMargins, singleBreaks, turnSheet, type PageBreakEditor, type WordSections } from "@/components/domain/configuration/templateWordSheets"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null> }

type TemplateWordEditorProps = {
  fields: WordField[]
  source: Blob | null
  disabled?: boolean
  readOnly?: boolean
  onChange: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

type PageEditor = { commands?: { setImage?: (attrs: Record<string, unknown>) => boolean } }
type SheetEditor = PageBreakEditor &
  PageEditor & {
    on: (event: string, listener: () => void) => void
    registerPlugin: (plugin: Plugin, order?: (plugin: Plugin, plugins: Plugin[]) => Plugin[]) => void
    doc?: { sections?: WordSections }
    presentationEditor?: {
      getActiveEditor?: () => PageEditor | null
      onLayoutUpdated?: (listener: () => void) => () => void
      scrollToPositionAsync?: (position: number, options: { block: "center" }) => Promise<boolean>
    }
  }
type ToolbarItem = { activate: () => void; deactivate: () => void }
type SuperDocLike = { activeEditor?: SheetEditor; toolbar?: { getToolbarItemByName: (name: string) => ToolbarItem | undefined } }

const dataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error("No se pudo leer la imagen"))
    reader.readAsDataURL(blob)
  })

export default function TemplateWordEditor({ fields, source, disabled = false, readOnly = false, onChange, handleRef }: TemplateWordEditorProps) {
  const builder = useRef<SuperDocTemplateBuilderHandle>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [start] = useState(() => ({ source }))
  const fieldsSeen = useRef<string | null>(null)
  const changed = useRef(onChange)
  const notify = useCallback((): void => {
    queueMicrotask(() => changed.current())
  }, [])

  useEffect(() => {
    changed.current = onChange
  }, [onChange])

  useEffect(() => {
    for (const root of [frame.current, document.getElementById(WORD_TOOLBAR_ID)]) if (root) translateWordTree(root)
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const element = record.target instanceof Element ? record.target : record.target.parentElement
        if (element) translateWordTree(element)
      }
    })
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-label", "placeholder"] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = { exportDocument: async () => (await builder.current?.exportTemplate({ triggerDownload: false })) ?? null }
    return () => {
      handleRef.current = null
    }
  }, [handleRef])

  const superDoc = useCallback((): SuperDocLike | null => (builder.current?.getSuperDoc() as SuperDocLike | null | undefined) ?? null, [])
  const pageEditor = useCallback((): PageEditor | null => {
    const editor = superDoc()?.activeEditor
    return editor?.presentationEditor?.getActiveEditor?.() ?? editor ?? null
  }, [superDoc])
  const sheetEditor = useCallback((): SheetEditor | null => {
    const editor = superDoc()?.activeEditor ?? null
    return editor !== null && pageEditor() === editor ? editor : null
  }, [pageEditor, superDoc])
  const markWideSheet = useCallback((): void => {
    const superdoc = superDoc()
    const item = superdoc?.toolbar?.getToolbarItemByName(WIDE_SHEET.name)
    if (!item || !superdoc?.activeEditor) return
    if (isWideSheet(superdoc.activeEditor.state)) item.activate()
    else item.deactivate()
  }, [superDoc])

  const followCursor = useCallback((editor: SheetEditor): void => {
    const view = editor.presentationEditor
    const stop = view?.onLayoutUpdated?.(() => {
      stop?.()
      void view.scrollToPositionAsync?.(editor.state.selection.head, { block: "center" })
    })
  }, [])
  const insertPageBreak = useCallback((): void => {
    const editor = sheetEditor()
    if (!editor) return
    followCursor(editor)
    breakPage(editor)
  }, [followCursor, sheetEditor])

  const ready = useCallback((): void => {
    const editor = superDoc()?.activeEditor
    if (!editor) return
    editor.registerPlugin(singleBreaks())
    editor.registerPlugin(pageBreakKey(insertPageBreak), (plugin, plugins) => [plugin, ...plugins])
    editor.on("update", notify)
    editor.on("update", markWideSheet)
    editor.on("selectionUpdate", markWideSheet)
  }, [insertPageBreak, markWideSheet, notify, superDoc])
  const turnWideSheet = useCallback((): void => {
    const editor = sheetEditor()
    if (!editor) return
    if (editor.doc?.sections) repeatMargins(editor.doc.sections)
    const transaction = turnSheet(editor.state)
    if (!transaction) return
    followCursor(editor)
    editor.dispatch(transaction)
  }, [followCursor, sheetEditor])
  const insertFacultyLogo = useCallback(async (): Promise<void> => {
    const editor = pageEditor()
    if (!editor?.commands?.setImage) return
    const response = await fetch(FACULTY_LOGO.source)
    if (!response.ok) return
    editor.commands.setImage({ src: await dataUrl(await response.blob()), alt: FACULTY_LOGO.label, title: FACULTY_LOGO.mark, size: FACULTY_LOGO.size })
  }, [pageEditor])
  const toolbar = useMemo((): ToolbarConfig => {
    const pageBreak = { type: "button", name: PAGE_BREAK.name, tooltip: PAGE_BREAK.label, icon: PAGE_BREAK.icon, command: () => insertPageBreak() }
    const wideSheet = { type: "button", name: WIDE_SHEET.name, tooltip: WIDE_SHEET.label, icon: WIDE_SHEET.icon, command: () => turnWideSheet() }
    const facultyLogo = { type: "button", name: FACULTY_LOGO.name, tooltip: FACULTY_LOGO.label, icon: FACULTY_LOGO.icon, command: () => insertFacultyLogo() }
    const config = { selector: `#${WORD_TOOLBAR_ID}`, responsiveToContainer: true, texts: WORD_TOOLBAR_TEXTS, groups: WORD_TOOLBAR_GROUPS, customButtons: [pageBreak, wideSheet, facultyLogo] }
    return config
  }, [insertFacultyLogo, insertPageBreak, turnWideSheet])
  const fieldsChanged = useCallback(
    (found: Array<{ id: string | number; alias: string }>): void => {
      const seen = JSON.stringify(found.map((field) => [field.id, field.alias]))
      if (fieldsSeen.current !== null && fieldsSeen.current !== seen) notify()
      fieldsSeen.current = seen
    },
    [notify],
  )

  return (
    <div ref={frame} className="contents" data-word-frame>
      <SuperDocTemplateBuilder
        ref={builder}
        document={{ source: start.source ?? undefined, mode: disabled || readOnly ? "viewing" : "editing" }}
        fields={{ available: fields }}
        menu={{ component: WordFieldMenu }}
        toolbar={readOnly ? undefined : toolbar}
        defaultLockMode="contentLocked"
        telemetry={{ enabled: false }}
        onReady={ready}
        onFieldsChange={fieldsChanged}
      />
    </div>
  )
}
