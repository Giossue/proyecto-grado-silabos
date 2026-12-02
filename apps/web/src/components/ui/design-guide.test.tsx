import { cleanup, render, screen } from "@testing-library/react"
import { readFileSync } from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { badgeVariants } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select"
import { sidebarMenuButtonVariants } from "@/components/ui/sidebar"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")
const classes = (value: string): string[] => value.split(/\s+/)

describe("estados de la guía de diseño de la UEB", () => {
  afterEach(cleanup)

  it("define las utilidades de foco, campos y transiciones", () => {
    for (const utility of ["focus-ring", "focus-ring-inset", "field-states", "field-states-within", "transition-control", "transition-interactive", "transition-surface", "transition-layout", "overlay-scrim"]) {
      expect(css).toContain(`@utility ${utility} {`)
    }
  })

  it("iguala las alturas de la guía y conserva el área táctil", () => {
    expect(css).toMatch(/--control-height: 2rem;/)
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*:root \{\s*--control-height: 2\.25rem;/)
    expect(classes(buttonVariants())).toContain("h-(--control-height)")
    expect(classes(buttonVariants({ size: "sm" }))).toContain("h-(--control-height-sm)")
    expect(classes(buttonVariants({ size: "lg" }))).toContain("h-(--control-height-lg)")
    expect(classes(buttonVariants({ size: "icon" }))).toContain("size-(--control-height)")
  })

  it("da a los botones el foco, el cursor encima y el estado abierto de la guía", () => {
    expect(classes(buttonVariants())).toEqual(expect.arrayContaining(["rounded-lg", "transition-interactive", "focus-ring", "hover:bg-button-primary/80", "disabled:opacity-50"]))
    expect(classes(buttonVariants({ variant: "outline" }))).toEqual(expect.arrayContaining(["bg-control", "hover:bg-control-hover", "aria-expanded:bg-control-hover"]))
    expect(classes(buttonVariants({ variant: "ghost" }))).toEqual(expect.arrayContaining(["hover:bg-muted", "aria-expanded:bg-muted"]))
    expect(classes(buttonVariants({ variant: "destructive" }))).toContain("[--focus-ring:var(--destructive-text)]")
  })

  it("cambia el borde de los campos al pasar, enfocar o invalidar", () => {
    render(
      <>
        <Input aria-label="Nombre" />
        <Select>
          <SelectTrigger aria-label="Carrera">
            <SelectValue />
          </SelectTrigger>
        </Select>
      </>
    )
    expect(screen.getByRole("textbox")).toHaveClass("h-(--control-height)")
    expect(screen.getByRole("combobox")).toHaveClass("data-[size=default]:h-(--control-height)")
    for (const field of [screen.getByRole("textbox"), screen.getByRole("combobox")]) {
      expect(field).toHaveClass("rounded-lg", "border-input", "bg-control", "field-states", "aria-invalid:ring-3", "aria-invalid:border-destructive")
    }
  })

  it("marca la pestaña activa como la guía y mantiene la variante de línea", () => {
    render(
      <>
        <Tabs defaultValue="a">
          <TabsList aria-label="Píldora">
            <TabsTrigger value="a">Uno</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs defaultValue="b">
          <TabsList aria-label="Línea" variant="line">
            <TabsTrigger value="b">Dos</TabsTrigger>
          </TabsList>
        </Tabs>
      </>
    )
    expect(screen.getByRole("tablist", { name: "Píldora" })).toHaveClass("bg-muted", "rounded-lg")
    expect(screen.getByRole("tab", { name: "Uno" })).toHaveClass("aria-selected:bg-primary", "aria-selected:text-primary-foreground", "aria-selected:shadow-surface", "hover:text-foreground", "focus-ring")
    expect(screen.getByRole("tab", { name: "Dos" })).toHaveClass("border-b-2", "aria-selected:border-primary", "aria-selected:text-primary")
  })

  it("pinta el elemento de la barra lateral como la guía", () => {
    expect(classes(sidebarMenuButtonVariants())).toEqual(
      expect.arrayContaining(["rounded-lg", "hover:bg-sidebar-hover", "active:bg-sidebar-pressed", "focus-ring-inset", "data-[active=true]:bg-sidebar-accent"])
    )
    expect(css).toContain('[data-sidebar="menu-button"][data-active="true"]::before')
    expect(css).toContain('[data-sidebar="menu-sub-button"][data-active="true"]::before')
  })

  it("deja las filas sin franjas, con el cursor encima y la selección de la guía", () => {
    const { container } = render(
      <Table label="Materias">
        <TableBody>
          <TableRow>
            <TableCell>Álgebra</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )
    const row = container.querySelector("tbody tr")!
    expect(row).toHaveClass("hover:bg-muted/50", "data-[state=selected]:bg-muted", "transition-interactive")
    expect(row.className).not.toContain("even:")
    expect(container.querySelector("td")!.className).not.toContain("border-l")
  })

  it("usa los tonos suaves en las insignias de estado", () => {
    expect(classes(badgeVariants({ variant: "success" }))).toEqual(expect.arrayContaining(["bg-success-soft", "text-success-soft-foreground"]))
    expect(classes(badgeVariants({ variant: "danger" }))).toEqual(expect.arrayContaining(["bg-destructive-soft", "text-destructive-soft-foreground"]))
    expect(classes(badgeVariants({ variant: "info" }))).toEqual(expect.arrayContaining(["bg-info-soft", "text-info-soft-foreground"]))
  })
})
