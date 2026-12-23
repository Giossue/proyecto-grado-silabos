import { act, render } from "@testing-library/react"
import { readFileSync } from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")

const mount = (scrollWidth: number, cards = true) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth)
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(900)
  const { container } = render(
    <Table label="Cuentas" cards={cards}>
      <TableHeader><TableRow><TableHead>Usuario</TableHead></TableRow></TableHeader>
      <TableBody><TableRow><TableCell>Ana</TableCell></TableRow></TableBody>
    </Table>,
  )
  act(() => undefined)
  return container
}

describe("encabezado fijo de las listas", () => {
  afterEach(() => vi.restoreAllMocks())

  it("cuando la tabla no cabe y se mueve de lado, el encabezado sigue fijo al bajar", () => {
    const container = mount(1000)
    expect(container.querySelector("[data-table-pin]")).not.toBeNull()
    expect(container.querySelector<HTMLElement>("[data-slot=table-container]")!.style.getPropertyValue("--table-height")).toBe("900px")
    expect(css).toMatch(/\[data-table-pin\] > \[data-slot='table-container'\] > table > thead \{[^}]*animation-timeline: --table-pin;/)
  })

  it("si la tabla cabe usa el encabezado pegajoso de siempre, y las que no son listas no lo fijan", () => {
    const fits = mount(600)
    expect(fits.querySelector("[data-table-pin]")).toBeNull()
    expect(fits.querySelector("[data-slot=table-container]")!.className).toContain("[&>table>thead]:sticky")
    vi.restoreAllMocks()
    expect(mount(1000, false).querySelector("[data-table-pin]")).toBeNull()
  })
})
