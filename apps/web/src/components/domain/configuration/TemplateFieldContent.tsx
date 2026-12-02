import type { TemplateField } from "@/api/template"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import type { RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import { RESPONSE_NODE, responseAnswered, responseAttrs } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { fieldFiller, fillerLabel } from "@/types/configuration"
import { isSignatureVariable, signatureLabel } from "@/lib/signatureVariables"

type TemplateFieldContentProps = { field: TemplateField; preview?: boolean; variables?: TemplateVariable[] }

const TEMPLATE_VIEW: RenderOptions = { template: true }

export function TemplateFieldContent({ field, preview = false, variables }: TemplateFieldContentProps) {
  const shown = (node: DocumentNode): DocumentNode[] => {
    if (node.type === RESPONSE_NODE && preview && !responseAnswered(responseAttrs(node))) return []
    if (node.type !== "variable") return [{ ...node, ...(node.content ? { content: node.content.flatMap(shown) } : {}) }]
    const id = String(node.attrs?.id ?? "")
    const label = variables?.find((item) => item.key === id)?.label
    if (preview && isSignatureVariable(id)) {
      const name = label || signatureLabel(id)
      return [{ type: "text", text: `(Espacio para ${name.charAt(0).toLowerCase()}${name.slice(1)})` }]
    }
    if (preview) return []

    return [{ type: "text", text: label || "Dato del sistema" }]
  }
  const content = shown(field.content)[0] ?? field.content
  const named = field.label.trim() !== "" && !(preview && field.label_in_document === false)

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {named || !preview ? (
        <div data-field-label className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          {named ? (
            <h4 className="min-w-0 break-words font-bold [overflow-wrap:anywhere]">{field.label}</h4>
          ) : !preview ? (
            <span className="text-xs italic text-muted-foreground">Campo sin nombre</span>
          ) : null}
          {!preview ? (
            <span className="ml-auto max-w-full rounded bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground" data-field-responsible>
              {fillerLabel(fieldFiller(field))}
            </span>
          ) : null}
        </div>
      ) : null}
      <div data-field-body>
        <FreeTextContent value={content} options={TEMPLATE_VIEW} />
      </div>
    </div>
  )
}
