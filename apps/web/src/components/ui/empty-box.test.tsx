import { render } from "@testing-library/react"
import { FileText } from "lucide-react"
import { describe, expect, it } from "vitest"
import { EmptyState } from "@/components/domain/EmptyState"
import { EmptyBox } from "@/components/ui/empty-box"
import { Table, TableBody, TableEmpty } from "@/components/ui/table"

const box = (container: HTMLElement): Element | null => container.querySelector('[data-slot="empty-box"]')

describe("caja de los listados vacíos", () => {
  it("es de adorno y toma los colores del tema, sin ninguno fijo", () => {
    const { container } = render(<EmptyBox />)
    expect(box(container)!.getAttribute("aria-hidden")).toBe("true")
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|(fill|stroke)="(?!none)/i)
  })

  it("sale en una tabla vacía y en un estado vacío, salvo que este traiga su propio ícono", () => {
    const table = render(
      <Table label="Prueba">
        <TableBody>
          <TableEmpty>Sin datos</TableEmpty>
        </TableBody>
      </Table>,
    )
    expect(box(table.container)).not.toBeNull()
    expect(table.container.textContent).toBe("Sin datos")
    expect(box(render(<EmptyState title="Sin datos" />).container)).not.toBeNull()
    expect(box(render(<EmptyState icon={FileText} title="Aún no está listo" />).container)).toBeNull()
  })
})
