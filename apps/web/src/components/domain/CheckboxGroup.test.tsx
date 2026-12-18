import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CheckboxGroup } from "@/components/domain/CheckboxGroup"

const items = [
  { id: "1", label: "Ciclo 1" },
  { id: "2", label: "Ciclo 2" },
]

describe("CheckboxGroup", () => {
  it("la casilla «Todos» marca todo y al pulsarla otra vez lo quita", () => {
    const onChange = vi.fn()
    const { rerender } = render(<CheckboxGroup title="Ciclos" items={items} selected={[]} onChange={onChange} />)

    fireEvent.click(screen.getByRole("checkbox", { name: "Todos" }))
    expect(onChange).toHaveBeenLastCalledWith(["1", "2"])
    rerender(<CheckboxGroup title="Ciclos" items={items} selected={["1", "2"]} onChange={onChange} />)
    expect(screen.getByRole("checkbox", { name: "Todos" }).getAttribute("aria-checked")).toBe("true")
    fireEvent.click(screen.getByRole("checkbox", { name: "Todos" }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it("queda a medias con una parte marcada y usa el nombre que se le da", () => {
    render(<CheckboxGroup title="Ciclos" allLabel="Todas" items={items} selected={["2"]} onChange={() => undefined} />)

    expect(screen.getByRole("checkbox", { name: "Todas" }).getAttribute("aria-checked")).toBe("mixed")
    expect(screen.getByRole("group", { name: "Ciclos" })).not.toBeNull()
  })

  it("sin título ni «Todos» deja solo las casillas y conserva el nombre del grupo", () => {
    render(<CheckboxGroup title="Descripción" showTitle={false} items={[{ id: "a", label: "Descripción" }]} selected={[]} onChange={() => undefined} />)

    expect(screen.getAllByRole("checkbox")).toHaveLength(1)
    expect(screen.getByRole("group", { name: "Descripción" })).not.toBeNull()
  })
})
