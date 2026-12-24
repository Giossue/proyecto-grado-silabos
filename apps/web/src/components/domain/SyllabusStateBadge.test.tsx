import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { activateRow } from "@/lib/rowActivation"

afterEach(cleanup)

describe("el chip del estado del sílabo", () => {
  afterEach(cleanup)

  it.each([
    ["en_coordinacion", "En coordinación", "Lo revisa la Coordinación de la carrera"],
    ["en_biblioteca", "En biblioteca", "Biblioteca revisa la bibliografía"],
    ["pendiente_firma_docente", "Pendiente de firma docente", "Queda pendiente la firma del docente"],
    ["correccion_biblioteca", "Corrección solicitada por Biblioteca", "vuelve a empezar en Coordinación"],
  ])("en «%s» dice el estado y, al enfocar la «i», explica dónde está el sílabo", async (status, label, explanation) => {
    render(<SyllabusStateBadge status={status} />)

    const chip = screen.getByRole("button", { name: label })
    await act(async () => {
      chip.focus()
    })

    expect(screen.getByRole("tooltip")).toHaveTextContent(explanation)
  })

  it("dentro de una fila que se puede pulsar, leer la explicación no abre el sílabo", () => {
    const open = vi.fn()
    render(
      <table>
        <tbody>
          <tr onClick={(event) => activateRow(event.nativeEvent, open)}>
            <td>
              <SyllabusStateBadge status="en_biblioteca" />
            </td>
          </tr>
        </tbody>
      </table>,
    )

    fireEvent.click(screen.getByRole("button", { name: "En biblioteca" }))

    expect(open).not.toHaveBeenCalled()
  })

  it("un estado que no conocemos se queda sin «i» y sin explicación que inventar", () => {
    render(<SyllabusStateBadge status="inventado" />)

    expect(screen.getByText("Estado no disponible")).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
