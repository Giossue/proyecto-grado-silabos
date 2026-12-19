import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { OptionsField, TextOptionsField, insertAtSelection } from "@/components/domain/syllabus/OptionsButton"
import { Textarea } from "@/components/ui/textarea"
import { flush } from "@/test/render"

const LONG = "Estudio de casos con un texto largo que debe verse completo"
const bank = [{ name: "Metodologías activas", options: ["Aula invertida", LONG, "Debate"] }]
const opciones = () => screen.queryByRole("button", { name: "Opciones" })

function Cell({ onValue }: { onValue?: (value: string) => void }) {
  const [value, setValue] = useState("Enfoque:")
  const change = (next: string): void => {
    setValue(next)
    onValue?.(next)
  }
  return (
    <TextOptionsField groups={bank} onValueChange={change}>
      <Textarea aria-label="Metodología" value={value} onChange={(event) => change(event.target.value)} />
    </TextOptionsField>
  )
}

describe("insertAtSelection", () => {
  it("pega en el cursor y deja un espacio si la letra anterior no lo es", () => {
    expect(insertAtSelection("Enfoque:", 8, 8, "Aula")).toEqual({ value: "Enfoque: Aula", caret: 13 })
    expect(insertAtSelection("Enfoque: ", 9, 9, "Aula")).toEqual({ value: "Enfoque: Aula", caret: 13 })
    expect(insertAtSelection("", 0, 0, "Aula")).toEqual({ value: "Aula", caret: 4 })
    expect(insertAtSelection("A y B", 2, 3, "o")).toEqual({ value: "A o B", caret: 3 })
  })
})

describe("botón «Opciones»", () => {
  it("aparece solo mientras el control tiene el foco", async () => {
    render(<Cell />)
    expect(opciones()).toBeNull()
    fireEvent.focus(screen.getByRole("textbox", { name: "Metodología" }))
    expect(opciones()).not.toBeNull()
    fireEvent.blur(screen.getByRole("textbox", { name: "Metodología" }))
    expect(opciones()).toBeNull()
  })

  it("sin opciones no aparece", () => {
    render(
      <OptionsField groups={[]} onPick={vi.fn()}>
        <input aria-label="Libre" />
      </OptionsField>,
    )
    fireEvent.focus(screen.getByRole("textbox", { name: "Libre" }))
    expect(opciones()).toBeNull()
  })

  it("muestra todas las opciones en una sola lista, en orden y sin título cuando hay un solo grupo", async () => {
    const user = userEvent.setup()
    render(<Cell />)
    await user.click(screen.getByRole("textbox", { name: "Metodología" }))
    await user.click(opciones()!)
    const panel = screen.getByRole("dialog", { name: "Opciones para pegar" })
    expect([...panel.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Aula invertida", LONG, "Debate"])
    expect(panel.querySelector("h3")).toBeNull()
    expect(screen.queryByText("Metodologías activas")).toBeNull()
  })

  it("con varios grupos pone el nombre de cada uno como una etiqueta pequeña sobre sus opciones", async () => {
    const user = userEvent.setup()
    const groups = [
      { name: "Metodologías activas", options: ["Aula invertida", "Debate"] },
      { name: null, options: ["Clase magistral"] },
      { name: "Evaluación", options: ["Rúbrica"] },
    ]
    render(
      <TextOptionsField groups={groups} onValueChange={vi.fn()}>
        <Textarea aria-label="Metodología" defaultValue="" />
      </TextOptionsField>,
    )
    await user.click(screen.getByRole("textbox", { name: "Metodología" }))
    await user.click(opciones()!)
    const panel = screen.getByRole("dialog", { name: "Opciones para pegar" })

    expect([...panel.querySelectorAll('[role="group"]')].map((group) => [group.getAttribute("aria-label"), group.querySelector("p")?.textContent, [...group.querySelectorAll("button")].map((button) => button.textContent)])).toEqual([
      ["Metodologías activas", "Metodologías activas", ["Aula invertida", "Debate"]],
      ["Otras opciones", "Otras opciones", ["Clase magistral"]],
      ["Evaluación", "Evaluación", ["Rúbrica"]],
    ])
    expect(screen.getByRole("button", { name: "Rúbrica" })).toBeTruthy()
  })

  it("lista las opciones con su texto completo y pega varias en el cursor sin cerrarse", async () => {
    const user = userEvent.setup()
    const onValue = vi.fn()
    render(<Cell onValue={onValue} />)
    const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Metodología" })
    await user.click(box)
    box.setSelectionRange(8, 8)
    await user.click(opciones()!)
    expect(screen.getByRole("button", { name: LONG })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Aula invertida" }))
    await flush()
    expect(box.value).toBe("Enfoque: Aula invertida")
    expect(onValue).toHaveBeenLastCalledWith("Enfoque: Aula invertida")
    await user.click(screen.getByRole("button", { name: LONG }))
    await flush()
    expect(box.value).toBe(`Enfoque: Aula invertida ${LONG}`)
  })

  it("Escape cierra el panel y devuelve el foco al control", async () => {
    const user = userEvent.setup()
    render(<Cell />)
    const box = screen.getByRole("textbox", { name: "Metodología" })
    await user.click(box)
    await user.click(opciones()!)
    expect(screen.getByRole("button", { name: "Aula invertida" })).toBeTruthy()
    await user.keyboard("{Escape}")
    await flush()
    expect(screen.queryByRole("button", { name: "Aula invertida" })).toBeNull()
    expect(document.activeElement).toBe(box)
    expect(opciones()).not.toBeNull()
  })

  it("el texto sigue siendo editable después de pegar", async () => {
    const user = userEvent.setup()
    render(<Cell />)
    const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Metodología" })
    await user.click(box)
    await user.click(opciones()!)
    await user.click(screen.getByRole("button", { name: "Aula invertida" }))
    await user.keyboard("{Escape}")
    await flush()
    await user.type(box, " propia", { initialSelectionStart: box.value.length, initialSelectionEnd: box.value.length })
    expect(box.value).toBe("Enfoque: Aula invertida propia")
  })
})
