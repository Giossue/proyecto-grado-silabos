import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { FormDialogActions } from "@/components/domain/FormDialogActions"

describe("FormDialogActions", () => {
  it("deja la acción secundaria a la izquierda y «Cancelar» con el botón principal juntos a la derecha", () => {
    render(<FormDialogActions close={vi.fn()} label="Guardar cambios" secondary={<button type="button">Desactivar facultad</button>} />)

    const cancel = screen.getByRole("button", { name: "Cancelar" })
    const save = screen.getByRole("button", { name: "Guardar cambios" })
    const secondary = screen.getByRole("button", { name: "Desactivar facultad" })
    expect(cancel.parentElement).toBe(save.parentElement)
    expect(cancel.parentElement).toHaveClass("ml-auto")
    expect(secondary.parentElement).toHaveClass("mr-auto")
    expect(secondary.parentElement).not.toBe(cancel.parentElement)
  })
})
