"use client"

import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { json, jsonLanguage } from "@codemirror/lang-json"
import { bracketMatching, defaultHighlightStyle, foldGutter, indentOnInput, syntaxHighlighting } from "@codemirror/language"
import { lintGutter, lintKeymap, linter, type Diagnostic } from "@codemirror/lint"
import { Compartment, EditorState } from "@codemirror/state"
import { EditorView, highlightActiveLine, highlightActiveLineGutter, hoverTooltip, keymap, lineNumbers } from "@codemirror/view"
import { handleRefresh, jsonCompletion, JSONValidation, jsonPointerForPosition, stateExtensions, updateSchema } from "codemirror-json-schema"
import { useEffect, useEffectEvent, useRef } from "react"
import { cn } from "@/lib/utils"
import { codeHelp, lintMessage, syntaxProblem, type JsonSchema, type SchemaError } from "@/lib/templateCode"

type TemplateCodeEditorProps = {
  value: string
  onChange: (value: string) => void
  schema: JsonSchema | null
  label: string
  readOnly?: boolean
  describedBy?: string
  className?: string
}

const theme = EditorView.theme({
  "&": { fontSize: "16px", color: "var(--foreground)", backgroundColor: "var(--background)", height: "100%" },
  "&.cm-focused": { outline: "2px solid var(--ring)", outlineOffset: "2px" },
  ".cm-scroller": { fontFamily: "var(--font-mono, ui-monospace, monospace)", lineHeight: "1.5" },
  ".cm-content": { caretColor: "var(--foreground)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  ".cm-gutters": { backgroundColor: "var(--muted)", color: "var(--muted-foreground)", borderRight: "1px solid var(--border)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklab, var(--accent) 45%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--accent)", color: "var(--foreground)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in oklab, var(--primary) 30%, transparent)" },
  ".cm-tooltip": { backgroundColor: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)", borderRadius: "6px", fontSize: "14px", maxWidth: "28rem" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" },
  ".cm-code-help": { display: "flex", flexDirection: "column", gap: "4px", padding: "6px 8px" },
  ".cm-code-help-type": { color: "var(--muted-foreground)", fontSize: "13px" },
  ".cm-diagnostic": { padding: "6px 8px" },
  ".cm-diagnosticSource": { display: "none" },
  ".cm-panels": { backgroundColor: "var(--card)", color: "var(--foreground)", borderColor: "var(--border)" },
  ".cm-panel.cm-panel-lint ul [aria-selected]": { backgroundColor: "var(--accent)", color: "var(--foreground)" },
  ".cm-panel.cm-panel-lint ul:focus [aria-selected]": { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" },
  ".cm-diagnostic-error": { borderLeft: "4px solid var(--destructive)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--destructive)", textUnderlineOffset: "3px" },
})

const spanishValidation = (): JSONValidation => Object.assign(new JSONValidation(), { rewriteError: (error: SchemaError) => lintMessage(error) })

function syntaxLinter(view: EditorView): Diagnostic[] {
  const text = view.state.doc.toString()
  const problem = syntaxProblem(text)
  if (!problem) return []
  const from = Math.min(problem.from, text.length)
  return [{ from, to: Math.min(from + 1, text.length), severity: "error", message: problem.message }]
}

function helpTooltip(schema: () => JsonSchema | null) {
  return hoverTooltip((view, pos, side) => {
    const root = schema()
    if (!root) return null
    const pointer = jsonPointerForPosition(view.state, pos, side, "json4")
    const help = pointer ? codeHelp(root, pointer) : null
    if (!help) return null
    const word = view.state.wordAt(pos)
    return {
      pos: word?.from ?? pos,
      end: word?.to ?? pos,
      above: true,
      create: () => {
        const dom = document.createElement("div")
        dom.className = "cm-code-help"
        dom.setAttribute("role", "tooltip")
        if (help.description) dom.append(Object.assign(document.createElement("p"), { textContent: help.description }))
        if (help.type) dom.append(Object.assign(document.createElement("p"), { className: "cm-code-help-type", textContent: help.type }))
        return { dom }
      },
    }
  })
}

export function TemplateCodeEditor({ value, onChange, schema, label, readOnly = false, describedBy, className }: TemplateCodeEditorProps) {
  const host = useRef<HTMLDivElement | null>(null)
  const view = useRef<EditorView | null>(null)
  const editable = useRef(new Compartment())
  const labels = useRef(new Compartment())
  const currentSchema = useRef<JsonSchema | null>(schema)
  const changed = useEffectEvent((text: string) => onChange(text))

  useEffect(() => {
    if (!host.current) return
    const validation = spanishValidation()
    const created = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          foldGutter(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          json(),
          jsonLanguage.data.of({ autocomplete: jsonCompletion() }),
          autocompletion(),
          linter(syntaxLinter, { delay: 300 }),
          linter((editor) => validation.doValidation(editor), { delay: 300, needsRefresh: handleRefresh }),
          lintGutter(),
          helpTooltip(() => currentSchema.current),
          stateExtensions((currentSchema.current ?? undefined) as Parameters<typeof stateExtensions>[0]),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...lintKeymap]),
          theme,
          EditorView.lineWrapping,
          editable.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
          labels.current.of(EditorView.contentAttributes.of({ "aria-label": label, ...(describedBy ? { "aria-describedby": describedBy } : {}) })),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed(update.state.doc.toString())
          }),
        ],
      }),
    })
    view.current = created
    return () => {
      created.destroy()
      view.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const current = view.current
    if (!current || current.state.doc.toString() === value) return
    current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } })
  }, [value])

  useEffect(() => {
    currentSchema.current = schema
    if (view.current) updateSchema(view.current, (schema ?? undefined) as Parameters<typeof updateSchema>[1])
  }, [schema])

  useEffect(() => {
    view.current?.dispatch({ effects: editable.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) })
  }, [readOnly])

  useEffect(() => {
    view.current?.dispatch({ effects: labels.current.reconfigure(EditorView.contentAttributes.of({ "aria-label": label, ...(describedBy ? { "aria-describedby": describedBy } : {}) })) })
  }, [label, describedBy])

  return <div ref={host} data-code-editor className={cn("min-h-0 overflow-hidden rounded-md border bg-background", className)} />
}
