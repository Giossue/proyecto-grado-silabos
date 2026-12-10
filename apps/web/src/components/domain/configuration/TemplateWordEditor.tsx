"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import SuperDocTemplateBuilder, { type SuperDocTemplateBuilderHandle, type ToolbarConfig } from "@superdoc-dev/template-builder"
import "superdoc/style.layered.css"
import { WordFieldMenu } from "@/components/domain/configuration/TemplateWordFields"
import { FACULTY_LOGO, translateWordTree, WORD_TOOLBAR_GROUPS, WORD_TOOLBAR_ID, WORD_TOOLBAR_TEXTS, type WordField } from "@/components/domain/configuration/templateWordFields"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null> }

type TemplateWordEditorProps = {
  fields: WordField[]
  source: Blob | null
  disabled?: boolean
  readOnly?: boolean
  onChange: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

type EditorLike = { on: (event: string, listener: () => void) => void }
type ImageEditor = { commands?: { setImage?: (attrs: Record<string, unknown>) => boolean } }
type SuperDocLike = { activeEditor?: ImageEditor & { presentationEditor?: { getActiveEditor?: () => ImageEditor | null } } }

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

  const ready = useCallback((): void => {
    const editor = (builder.current?.getSuperDoc() as { activeEditor?: EditorLike } | null | undefined)?.activeEditor
    if (!editor) return
    editor.on("update", notify)
  }, [notify])
  const insertFacultyLogo = useCallback(async (): Promise<void> => {
    const superdoc = builder.current?.getSuperDoc() as SuperDocLike | null | undefined
    const editor = superdoc?.activeEditor?.presentationEditor?.getActiveEditor?.() ?? superdoc?.activeEditor
    if (!editor?.commands?.setImage) return
    const response = await fetch(FACULTY_LOGO.source)
    if (!response.ok) return
    editor.commands.setImage({ src: await dataUrl(await response.blob()), alt: FACULTY_LOGO.label, title: FACULTY_LOGO.mark, size: FACULTY_LOGO.size })
  }, [])
  const toolbar = useMemo((): ToolbarConfig => {
    const facultyLogo = { type: "button", name: FACULTY_LOGO.name, tooltip: FACULTY_LOGO.label, icon: FACULTY_LOGO.icon, command: () => insertFacultyLogo() }
    const config = { selector: `#${WORD_TOOLBAR_ID}`, responsiveToContainer: true, texts: WORD_TOOLBAR_TEXTS, groups: WORD_TOOLBAR_GROUPS, customButtons: [facultyLogo] }
    return config
  }, [insertFacultyLogo])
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
