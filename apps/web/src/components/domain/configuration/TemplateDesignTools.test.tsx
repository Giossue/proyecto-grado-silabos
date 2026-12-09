import { fireEvent, render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { body, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { TemplateDesignTools } from "@/components/domain/configuration/TemplateDesignTools"
import { layoutOf, styleDraftOf, type DocumentLayoutOptions } from "@/lib/documentLayout"
import type { DocumentStyle } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

const options: DocumentLayoutOptions = { margins: [{ value: 1.5, label: "1,5 cm" }, { value: 2, label: "2,0 cm" }], title_sizes: [{ value: 14, label: "14 pt" }], section_sizes: [{ value: 11, label: "11 pt" }], body_sizes: [{ value: 11, label: "11 pt" }] }
const layout = layoutOf({ margin_cm: 1.5, title_font_size: 14, section_font_size: 11, body_font_size: 11 })
const style = styleDraftOf(definition.document as unknown as DocumentStyle)

const mountTools = async () => {
  const onStyle = vi.fn()
  render(<TemplateDesignTools options={options} layout={layout} style={style} onLayout={vi.fn()} onStyle={onStyle} />)
  await settle()
  return { onStyle }
}
const control = <T extends HTMLElement = HTMLInputElement>(id: string): T => body().querySelector<T>(`#template-style-${id}`)!
const choices = async (id: string): Promise<string[]> => {
  await press(control(id))
  const labels = [...body().querySelectorAll('[role="option"]')].map((option) => option.textContent!.trim())
  fireEvent.keyDown(document.activeElement ?? body(), { key: "Escape" })
  await settle()
  return labels
}

describe("TemplateDesignTools: controles del «Diseño del documento»", () => {
  it("ofrece las opciones y los límites de cada estilo", async () => {
    await mountTools()

    expect(await choices("paper")).toEqual(["Carta", "A4", "Oficio"])
    expect(await choices("orientation")).toEqual(["Vertical", "Horizontal"])
    expect(await choices("font_family")).toEqual(["Arial", "Calibri", "Times New Roman", "Verdana", "Georgia"])
    expect(await choices("body-alignment")).toEqual(["Izquierda", "Centrada", "Derecha", "Justificada"])
    expect(control("line_height")).toMatchObject({ type: "number", min: "1", max: "3" })
    expect(control("paragraph_spacing_pt")).toMatchObject({ type: "number", min: "0", max: "36" })
    expect(control("empty_text").maxLength).toBe(120)
    expect(body().querySelector("#template-layout-margin_cm")).not.toBeNull()
    expect(body().querySelector("#template-layout-title_font_size")).not.toBeNull()
  })

  it("solo acepta interlineado y espacio dentro del rango permitido", async () => {
    const { onStyle } = await mountTools()

    fireEvent.change(control("line_height"), { target: { value: "4" } })
    fireEvent.change(control("paragraph_spacing_pt"), { target: { value: "-2" } })
    await settle()
    expect(onStyle).not.toHaveBeenCalled()

    fireEvent.change(control("line_height"), { target: { value: "1.5" } })
    await settle()
    expect(onStyle).toHaveBeenCalledTimes(1)
    expect(onStyle.mock.calls[0]![0]).toEqual({ ...style, line_height: 1.5 })
  })
})
