import { cleanup, render } from "@testing-library/react"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { Badge } from "@/components/ui/badge"
import { afterEach, describe, expect, it } from "vitest"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

describe("TableRow", () => {
  afterEach(cleanup)

  it("solo trata como casilla de la tarjeta a la primera celda con casilla y sin encabezado", () => {
    const { container } = render(
      <Table label="Materias">
        <TableHeader>
          <TableRow>
            <TableHead />
            <TableHead>Materia</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>
              <input type="checkbox" aria-label="Seleccionar la materia" />
            </TableCell>
            <TableCell>Álgebra Lineal</TableCell>
            <TableCell data-card-span="full">
              <input type="checkbox" aria-label="Seleccionar el paralelo" />
              Paralelo A
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )

    const cells = Array.from(container.querySelectorAll("tbody td"))

    expect(cells.map((cell) => cell.getAttribute("data-card-role"))).toEqual([
      "select",
      "title",
      "data",
    ])
    expect(cells[2]).toHaveAttribute("data-card-wide", "true")
  })

  it("el texto que solo se ve en la tarjeta del celular no vuelve ancha la columna", () => {
    const { container } = render(
      <Table label="Revisiones">
        <TableHeader>
          <TableRow>
            <TableHead>Carrera</TableHead>
            <TableHead>Asignatura</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Software</TableCell>
            <TableCell>
              Álgebra lineal
              <TableCardLine>Facultad de Ciencias Administrativas · Software</TableCardLine>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )

    expect(container.querySelectorAll("tbody td")[1]).toHaveAttribute("data-card-wide", "false")
  })

  it("un título corto con su distintivo no se parte y uno largo sí", () => {
    const { container } = render(
      <Table label="Carreras">
        <TableHeader>
          <TableRow>
            <TableHead>Carrera</TableHead>
            <TableHead>Facultad</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>
              Carrera E2E HABPG
              <Badge>Inactiva</Badge>
            </TableCell>
            <TableCell>Facultad E2E HABPG Norte</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Ingeniería en Sistemas Computacionales</TableCell>
            <TableCell>Ciencias</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )

    const titles = container.querySelectorAll('tbody td[data-card-role="title"]')
    expect(titles[0]).toHaveAttribute("data-card-wide", "false")
    expect(titles[1]).toHaveAttribute("data-card-wide", "true")
  })

  it("una celda marcada no lleva etiqueta en la tarjeta y las demás conservan su encabezado", () => {
    const { container } = render(
      <Table label="Expedientes">
        <TableHeader>
          <TableRow>
            <TableHead>Materia</TableHead>
            <TableHead>Docente</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Álgebra Lineal</TableCell>
            <TableCell>Ana Pérez</TableCell>
            <TableCell data-card-no-label="true">Aprobado</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )

    expect(
      Array.from(container.querySelectorAll("tbody td")).map((cell) =>
        cell.getAttribute("data-label")
      )
    ).toEqual(["", "Docente", ""])
  })
})

describe("espaciado de las tablas", () => {
  afterEach(cleanup)

  const draw = (cards?: boolean) =>
    render(
      <Table label="Materias" cards={cards}>
        <TableHeader>
          <TableRow>
            <TableHead>Materia</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Álgebra Lineal</TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="py-0">Con ajuste propio</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    ).container

  it("las listas dan 20 px a los lados sin cambiar la letra ni el color del encabezado", () => {
    const container = draw()
    expect(container.querySelector("table")).toHaveClass("text-base")
    expect(container.querySelector("th")).toHaveClass("px-5", "py-0", "h-10", "text-foreground", "font-medium")
    expect(container.querySelector("th")).not.toHaveClass("py-3")
    expect(container.querySelector("th")).not.toHaveClass("text-xs", "text-muted-foreground")
    expect(container.querySelector("td")).toHaveClass("px-5", "py-4")
  })

  it("el ajuste propio de una celda sigue mandando", () => {
    const cell = draw().querySelectorAll("td")[1]!
    expect(cell).toHaveClass("py-0", "px-5")
    expect(cell).not.toHaveClass("py-4")
  })

  it("las cuadrículas de edición conservan el espaciado compacto", () => {
    const container = draw(false)
    expect(container.querySelector("table")).toHaveClass("text-base")
    expect(container.querySelector("td")).toHaveClass("p-2")
    expect(container.querySelector("th")).toHaveClass("px-2")
  })
})

describe("encabezado fijo", () => {
  const container = (cards: boolean): HTMLElement => {
    const view = render(
      <Table label="Prueba" cards={cards}>
        <TableHeader>
          <TableRow>
            <TableHead>Materia</TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    )
    return view.container.querySelector<HTMLElement>('[data-slot="table-container"]')!
  }

  it("las tablas de lista dejan el encabezado a la vista al bajar", () => {
    expect(container(true).className).toContain("sm:[&>table>thead]:sticky")
    expect(container(true).className).not.toContain("overflow-x-auto")
  })

  it("las tablas del formulario no cambian", () => {
    expect(container(false).className).not.toContain("sticky")
    expect(container(false).className).toContain("overflow-x-auto")
  })

  it("las filas de una tabla de lista alternan el fondo y las del formulario no", () => {
    const rows = (cards: boolean) =>
      render(
        <Table label="Filas" cards={cards}>
          <TableBody>
            <TableRow>
              <TableCell>Uno</TableCell>
            </TableRow>
          </TableBody>
        </Table>,
      ).container.querySelector("tbody tr")!.className

    expect(rows(true)).toContain("sm:even:bg-muted")
    cleanup()
    expect(rows(false)).not.toContain("even:")
  })
})
