import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { DatePicker } from "@/components/DatePicker"
import { Button } from "@/components/ui/button"
import { flush, renderWithProviders } from "@/test/render"

function Form({ required = true, day }: { required?: boolean; day: string }) {
  return (
    <form>
      <DatePicker id="d" value={day} required={required} />
      <Button type="submit">Guardar</Button>
    </form>
  )
}

const submit = (): HTMLButtonElement => screen.getByRole("button", { name: "Guardar" })

describe("DatePicker obligatorio", () => {
  it("no deshabilita el botón de enviar aunque falte la fecha", async () => {
    renderWithProviders(<Form day="" />)
    await flush()

    expect(submit().disabled).toBe(false)
  })

  it("si no es obligatorio no estorba", async () => {
    renderWithProviders(<Form day="" required={false} />)
    await flush()

    expect(submit().disabled).toBe(false)
  })

  it("muestra la fecha elegida con el formato de Ecuador", async () => {
    renderWithProviders(<Form day="2026-12-01" />)
    await flush()

    expect(document.getElementById("d")?.textContent).toContain("1 dic 2026")
  })
})

describe("DatePicker con un primer día permitido", () => {
  it("se abre en ese mes aunque todavía falte para llegar", async () => {
    const year = new Date().getFullYear() + 2
    renderWithProviders(<DatePicker id="d" minValue={`${year}-03-10`} />)
    await flush()
    fireEvent.click(document.getElementById("d")!)
    await flush()

    expect(screen.getByRole("grid").getAttribute("aria-label")).toBe(`marzo ${year}`)
  })
})
