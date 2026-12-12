import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { appTableOptions } from "@/components/domain/syllabus/appTableOptions"
import { renderFreeText } from "@/components/domain/syllabus/freeTextRender"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const paragraph = (text: string): DocumentNode => ({ type: "paragraph", content: [{ type: "text", text }] })

const table: DocumentNode = {
  type: "table",
  content: [
    { type: "tableRow", content: [{ type: "tableHeader", content: [paragraph("Unidad"), paragraph("y tema")] }] },
    { type: "tableRow", content: [{ type: "tableCell", content: [paragraph("Uno")] }] },
  ],
}

describe("tablas de la plantilla en la pantalla", () => {
  it("el encabezado de varios párrafos conserva su margen arriba y abajo", () => {
    const { container } = render(<>{renderFreeText(table, appTableOptions("Tabla"))}</>)
    const head = container.querySelector("th")!

    expect(head.textContent).toBe("Unidady tema")
    expect(head).toHaveClass("py-3")
  })
})
