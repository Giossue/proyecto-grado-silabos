import { fireEvent, render, within } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"

function Answer({ removable = false, initial }: { removable?: boolean; initial?: string }) {
  const [value, setValue] = useState<string | undefined>(initial)
  return <ChoiceGroup label="Respuesta" value={value} removable={removable} options={[{ value: "si", label: "Sí" }, { value: "no", label: "No" }]} onValueChange={setValue} />
}

describe("ChoiceGroup", () => {
  it("empieza sin marcar y marca la opción elegida sin pasar de no controlado a controlado", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const view = render(<Answer />)
    const radios = () => [...view.container.querySelectorAll('[role="radio"]')]
    expect(radios().map((radio) => radio.getAttribute("aria-checked"))).toEqual(["false", "false"])

    fireEvent.click(radios()[1]!)

    expect(radios().map((radio) => radio.getAttribute("aria-checked"))).toEqual(["false", "true"])
    expect(warn.mock.calls.flat().join(" ")).not.toContain("uncontrolled")
    warn.mockRestore()
    view.unmount()
  })

  it("con «removable», «Quitar elección» sale solo con algo marcado y deja todo sin marcar", () => {
    const view = render(<Answer removable initial="no" />)
    const clear = within(view.container).getByRole("button", { name: "Quitar elección de Respuesta" })
    expect(clear.textContent).toBe("Quitar elección")

    fireEvent.click(clear)

    expect(within(view.container).getAllByRole("radio").map((radio) => radio.getAttribute("aria-checked"))).toEqual(["false", "false"])
    expect(within(view.container).queryByRole("button", { name: /Quitar elección/ })).toBeNull()
    view.unmount()

    const fixed = render(<Answer initial="no" />)
    expect(within(fixed.container).queryByRole("button", { name: /Quitar elección/ })).toBeNull()
    fixed.unmount()
  })
})
