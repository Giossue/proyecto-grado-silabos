"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import type { OfficeBack } from "@/components/domain/configuration/templateOfficeBar"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { wordFields } from "@/components/domain/configuration/templateWordFields"
import type { SheetInventory, SheetSelection } from "@/components/domain/configuration/sheetReview"
import { TemplateOfficeBack } from "@/components/domain/configuration/TemplateOfficeBack"
import { TemplateOfficeStructure } from "@/components/domain/configuration/TemplateOfficeStructure"
import { TemplateSheetPanel } from "@/components/domain/configuration/TemplateSheetPanel"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { EditorOpening } from "@/components/domain/loading/EditorOpening"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

const NO_SYSTEM: TemplateVariable[] = []
const INVENTORY_DELAY_MS = 800
const TemplateWordEditor = dynamic(() => import("@/components/domain/configuration/TemplateWordEditor"), { ssr: false, loading: () => <EditorOpening /> })

type TemplateDocumentEditorProps = {
  templateId: string
  sections: DraftSections
  variables?: TemplateVariable[]
  fullHeight?: boolean
  disabled?: boolean
  onChange: () => void
  onSave: () => void
  onBack: (place: OfficeBack) => void
  onLeave?: () => void
  editorRef: RefObject<WordEditorHandle | null>
}

export function TemplateDocumentEditor({ templateId, sections, variables = NO_SYSTEM, fullHeight = false, disabled = false, onChange, onSave, onBack, onLeave, editorRef }: TemplateDocumentEditorProps) {
  const fields = useMemo(() => wordFields(sections, variables), [sections, variables])
  const form = useMemo(() => formFromSections(sections), [sections])
  const [place, setPlace] = useState<OfficeBack>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [inventory, setInventory] = useState<SheetInventory | null>(null)
  const [selection, setSelection] = useState<SheetSelection | null>(null)
  const timer = useRef(0)

  const ask = useCallback((): void => editorRef.current?.askInventory(), [editorRef])
  const askSoon = useCallback((): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(ask, INVENTORY_DELAY_MS)
  }, [ask])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (panelOpen) ask()
  }, [panelOpen, ask])

  const changed = useCallback((): void => {
    onChange()
    if (panelOpen) askSoon()
  }, [onChange, panelOpen, askSoon])
  const placed = useCallback(
    (found: OfficeBack): void => {
      setPlace(found)
      onBack(found)
    },
    [onBack],
  )

  return (
    <div className={`flex ${fullHeight ? "h-full" : "h-[calc(100dvh-6rem)] min-h-120"}`} data-template-document>
      <div className="min-w-0 flex-1">
        <TemplateWordEditor
          templateId={templateId}
          fields={fields}
          form={form}
          disabled={disabled}
          onChange={changed}
          onSave={onSave}
          onBack={placed}
          onInventory={setInventory}
          onSelection={setSelection}
          onPluginReady={() => panelOpen && ask()}
          handleRef={editorRef}
        />
      </div>
      {panelOpen ? <TemplateSheetPanel fields={fields} inventory={inventory} selection={selection} disabled={disabled} onGo={(key) => editorRef.current?.goTo(key)} onRedraw={(question) => editorRef.current?.redraw(question)} onClose={() => setPanelOpen(false)} /> : null}
      {place !== null && place !== "broken"
        ? createPortal(
            <>
              {onLeave ? <TemplateOfficeBack onBack={onLeave} /> : null}
              <TemplateOfficeStructure open={panelOpen} onToggle={() => setPanelOpen((open) => !open)} />
            </>,
            place,
          )
        : null}
    </div>
  )
}
