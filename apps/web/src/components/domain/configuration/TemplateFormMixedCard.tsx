"use client"

import type { Editor } from "@tiptap/core"
import { NodeSelection } from "@tiptap/pm/state"
import { ListPlus, PencilLine, Trash2 } from "lucide-react"
import type { TemplateField } from "@/api/template"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { cardCatalog, keepFocus, SystemDataTool, TextFormatTools, ToolDivider, useCardEditor } from "@/components/domain/configuration/TemplateFormTextCard"
import { TemplateResponseTool } from "@/components/domain/configuration/TemplateResponseTool"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { Button } from "@/components/ui/button"
import { RESPONSE_NODE } from "@silabos/shared/lib/responseKinds"
import { nodesOfType, type DocumentNode, type TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateFormMixedCardProps = {
  draft: TemplateDraft
  field: TemplateField
  editable: boolean
  variables?: TemplateVariable[]
  autoFocus?: boolean
}

const NO_VARIABLES: TemplateVariable[] = []
const WITH_ANSWERS = "El docente llena las respuestas. Haga clic en una respuesta para cambiarla o quitarla."
const WITHOUT_ANSWERS = "El docente recibe este texto y lo puede cambiar."

const answerChosen = (editor: Editor | null): boolean => {
  const selection = editor?.state.selection
  return selection instanceof NodeSelection && selection.node.type.name === RESPONSE_NODE
}

export function TemplateFormMixedCard({ draft, field, editable, variables = NO_VARIABLES, autoFocus = false }: TemplateFormMixedCardProps) {
  const tools = useCardEditor(draft, editable, autoFocus)
  const { editor, ready, attach, routeHistory } = tools
  const catalog = cardCatalog(draft, variables)
  const name = field.label.trim()
  const chosen = ready && answerChosen(editor)
  const answers = nodesOfType(field.content, RESPONSE_NODE).length

  const removeAnswer = (): void => {
    if (chosen) editor!.chain().focus().deleteSelection().run()
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-form-mixed={field.id}>
      <div className="flex min-w-0 flex-col rounded-lg border border-input bg-control">
        <div role="toolbar" aria-label="Formato del texto" className="flex flex-wrap items-center gap-0.5 border-b p-1">
          <TextFormatTools tools={tools} />
          <ToolDivider />
          <TemplateResponseTool
            variant="card"
            editor={editor}
            disabled={!editable}
            label={chosen ? "Cambiar respuesta" : "Insertar respuesta"}
            icon={chosen ? PencilLine : ListPlus}
            sources={conditionSourcesBefore(draft.sections, field.id)}
            usedIds={draft.responseIds}
            claimSource={draft.claimSource}
          />
          <Button type="button" variant="ghost" size="sm" disabled={!chosen} data-answer-remove onMouseDown={keepFocus} onClick={removeAnswer}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Quitar respuesta
          </Button>
          {catalog.length ? (
            <>
              <ToolDivider />
              <SystemDataTool tools={tools} catalog={catalog} />
            </>
          ) : null}
        </div>
        <div className="min-w-0 px-3 py-2 text-sm [&_.ProseMirror]:min-h-16" onKeyDownCapture={routeHistory}>
          <FreeTextEditor
            id={`form-mixed-${field.id}`}
            ref={attach}
            value={field.content}
            label={name ? `Texto de ${name}` : "Texto"}
            blocks="configure"
            disabled={!editable}
            variables={catalog}
            toolbar={false}
            allowTables={false}
            plainPaste
            align
            bare
            onValueChange={(content: DocumentNode) => draft.setFieldContent(field.id, content)}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{answers ? WITH_ANSWERS : WITHOUT_ANSWERS}</p>
    </div>
  )
}
