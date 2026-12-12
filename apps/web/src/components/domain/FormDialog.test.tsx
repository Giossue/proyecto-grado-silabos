import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { FormDialog } from "@/components/domain/FormDialog"

const contentScroll = () => screen.getByText("Contenido").closest('[data-slot="scroll-area"]')

describe("FormDialog", () => {
  it("desplaza el contenido dentro de una sola barra", () => {
    render(
      <FormDialog open showTrigger={false} triggerLabel="Abrir" title="Ventana">
        <p>Contenido</p>
      </FormDialog>,
    )

    expect(contentScroll()).not.toBeNull()
  })

  it("con ownScroll deja que el contenido maneje su propio desplazamiento", () => {
    render(
      <FormDialog open showTrigger={false} triggerLabel="Abrir" title="Ventana" ownScroll>
        <p>Contenido</p>
      </FormDialog>,
    )

    expect(contentScroll()).toBeNull()
    expect(screen.getByText("Contenido").parentElement?.className).toContain("min-h-0")
  })
})
