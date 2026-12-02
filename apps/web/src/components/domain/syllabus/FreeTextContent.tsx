import { freeTextPlain, isFreeTextDocument, renderFreeText, type RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import "./FreeTextContent.css"

/** `emptyText: null` dibuja el texto aunque solo tenga espacio (por ejemplo, el lugar de una firma sin firmar). */
type FreeTextContentProps = { value: unknown; emptyText?: string | null; options?: RenderOptions }

export function FreeTextContent({ value, emptyText = "Sin contenido", options }: FreeTextContentProps) {
  if ((typeof value === "string" && value.trim() !== "") || typeof value === "number") {
    return <p className="whitespace-pre-wrap text-sm">{value}</p>
  }
  const document = isFreeTextDocument(value) ? value : null
  const serialized = document === null ? "" : JSON.stringify(document)
  const empty = document === null || (freeTextPlain(document).trim() === "" && !serialized.includes('"table"') && !serialized.includes('"documentBlock"'))
  if (empty && (emptyText !== null || document === null)) return emptyText === null ? null : <p className="text-sm text-muted-foreground">{emptyText}</p>

  return <div className="free-text-content text-sm">{renderFreeText(document, options)}</div>
}
