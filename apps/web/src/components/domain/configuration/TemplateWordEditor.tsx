"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import SuperDocTemplateBuilder, { type SuperDocTemplateBuilderHandle } from "@superdoc-dev/template-builder"
import "superdoc/style.layered.css"
import { WordFieldList, WordFieldMenu } from "@/components/domain/configuration/TemplateWordFields"
import { WORD_ARIA_LABELS, WORD_TOOLBAR_EXCLUDED, WORD_TOOLBAR_TEXTS, type WordField } from "@/components/domain/configuration/templateWordFields"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null> }

type TemplateWordEditorProps = {
  fields: WordField[]
  source: Blob | null
  initialHtml: string | null
  disabled: boolean
  onChange: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

type EditorLike = { commands: { insertContent: (value: string) => unknown }; on: (event: string, listener: () => void) => void }

export default function TemplateWordEditor({ fields, source, initialHtml, disabled, onChange, handleRef }: TemplateWordEditorProps) {
  const builder = useRef<SuperDocTemplateBuilderHandle>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [start] = useState(() => ({ source, initialHtml }))
  const fieldsSeen = useRef<string | null>(null)
  const changed = useRef(onChange)
  const notify = useCallback((): void => {
    queueMicrotask(() => changed.current())
  }, [])

  useEffect(() => {
    changed.current = onChange
  }, [onChange])

  useEffect(() => {
    const root = frame.current
    if (!root) return
    const translate = (): void => {
      for (const element of root.querySelectorAll<HTMLElement>("[aria-label]")) {
        const current = element.getAttribute("aria-label") ?? ""
        const spanish = WORD_ARIA_LABELS[current]
        if (spanish && spanish !== current) element.setAttribute("aria-label", spanish)
      }
    }
    translate()
    const observer = new MutationObserver(translate)
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] })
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
    if (!start.source && start.initialHtml) {
      editor.commands.insertContent(start.initialHtml)
      notify()
    }
    editor.on("update", notify)
  }, [notify, start])
  const fieldsChanged = useCallback(
    (found: Array<{ id: string | number; alias: string }>): void => {
      const seen = JSON.stringify(found.map((field) => [field.id, field.alias]))
      if (fieldsSeen.current !== null && fieldsSeen.current !== seen) notify()
      fieldsSeen.current = seen
    },
    [notify],
  )

  return (
    <div ref={frame} className="contents">
      <SuperDocTemplateBuilder
        ref={builder}
        document={{ source: start.source ?? undefined, mode: disabled ? "viewing" : "editing" }}
        fields={{ available: fields }}
        menu={{ component: WordFieldMenu }}
        list={{ position: "right", component: WordFieldList }}
        toolbar={{ responsiveToContainer: true, texts: WORD_TOOLBAR_TEXTS, excludeItems: WORD_TOOLBAR_EXCLUDED }}
        defaultLockMode="contentLocked"
        telemetry={{ enabled: false }}
        onReady={ready}
        onFieldsChange={fieldsChanged}
      />
    </div>
  )
}
