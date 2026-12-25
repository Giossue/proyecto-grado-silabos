import { render } from "@testing-library/react"
import { FileText } from "lucide-react"
import { describe, expect, it } from "vitest"
import { EmptyState } from "@/components/domain/EmptyState"
import { EmptyBox } from "@/components/ui/empty-box"
import { RestrictedAccess } from "@/components/ui/restricted-access"
import { Table, TableBody, TableEmpty } from "@/components/ui/table"

const box = (container: HTMLElement): Element | null => container.querySelector('[data-slot="empty-box"]')

describe("caja de los listados vacíos", () => {
  it("es de adorno y toma los colores del tema, sin ninguno fijo", () => {
    for (const drawing of [<EmptyBox key="caja" />, <RestrictedAccess key="candado" />]) {
      const { container } = render(drawing)
      expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true")
      expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|(fill|stroke)="(?!none)/i)
    }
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

  it("la frase se ve igual en una tabla y en una tarjeta", () => {
    const title = (container: HTMLElement) => container.querySelector('[data-slot="empty-title"]')!.className
    const table = render(
      <Table label="Prueba">
        <TableBody>
          <TableEmpty>No hay datos</TableEmpty>
        </TableBody>
      </Table>,
    )
    expect(title(table.container)).toBe(title(render(<EmptyState title="No hay datos" />).container))
  })

  it("ninguna pantalla dibuja la suya ni usa otra redacción", () => {
    const sources = Object.entries(import.meta.glob<string>("/src/{app,components}/**/*.tsx", { query: "?raw", import: "default", eager: true })).filter(([path]) => !path.includes(".test."))
    const drawn = sources.filter(([path, code]) => !path.startsWith("/src/components/ui/") && /@\/components\/ui\/empty(-box|-message)?"/.test(code)).map(([path]) => path)
    expect(drawn.sort()).toEqual(["/src/components/domain/EmptyState.tsx", "/src/components/domain/ai/TeacherAssistant.tsx"])
    const texts = sources.flatMap(([, code]) => [...code.matchAll(/<EmptyState[^>]*?title="([^"]+)"|<TableEmpty[^>]*>([^<{]+)</g)].map((found) => (found[1] ?? found[2])!))
    expect(texts.length).toBeGreaterThan(30)
    expect(texts.filter((text) => !/^(No hay |Ning[uú]na? .+ coincide con la búsqueda$|La carrera está inactiva$|El PDF aún no está listo$|No tiene asignaciones vigentes$)/.test(text))).toEqual([])
  })
})
