"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import SuperDocTemplateBuilder, { type SuperDocTemplateBuilderHandle } from "@superdoc-dev/template-builder"
import "superdoc/style.layered.css"
import { WordFieldMenu } from "@/components/domain/configuration/TemplateWordFields"
import { spanishHint, WORD_ARIA_LABELS, WORD_HINT_SELECTOR, WORD_TOOLBAR_GROUPS, WORD_TOOLBAR_ID, WORD_TOOLBAR_TEXTS, type WordField } from "@/components/domain/configuration/templateWordFields"

export type WordEditorHandle = { exportDocument: () => Promise<Blob | null> }

type TemplateWordEditorProps = {
  fields: WordField[]
  source: Blob | null
  disabled: boolean
  onChange: () => void
  handleRef?: RefObject<WordEditorHandle | null>
}

type EditorLike = { on: (event: string, listener: () => void) => void }

export default function TemplateWordEditor({ fields, source, disabled, onChange, handleRef }: TemplateWordEditorProps) {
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
    const roots = [frame.current, document.getElementById(WORD_TOOLBAR_ID)].filter((root): root is HTMLElement => root !== null)
    const translate = (): void => {
      for (const element of roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>("[aria-label]")])) {
        const current = element.getAttribute("aria-label") ?? ""
        const spanish = WORD_ARIA_LABELS[current]
        if (spanish && spanish !== current) element.setAttribute("aria-label", spanish)
      }
      for (const element of roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>(WORD_HINT_SELECTOR)])) {
        const spanish = spanishHint(element.textContent ?? "")
        if (spanish) element.textContent = spanish
      }
    }
    translate()
    const observer = new MutationObserver(translate)
    for (const root of roots) observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-label"] })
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
        toolbar={{ selector: `#${WORD_TOOLBAR_ID}`, responsiveToContainer: true, texts: WORD_TOOLBAR_TEXTS, groups: WORD_TOOLBAR_GROUPS }}
        defaultLockMode="contentLocked"
        telemetry={{ enabled: false }}
        onReady={ready}
        onFieldsChange={fieldsChanged}
      />
    </div>
  )
}
