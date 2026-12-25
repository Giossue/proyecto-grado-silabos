import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { ColumnsMenu } from "@/components/domain/ColumnsMenu"

const mount = () =>
  render(
    <main>
      <div>
        <ColumnsMenu />
      </div>
      <table>
        <thead>
          <tr>
            <th>Materia</th>
            <th>Ciclo</th>
            <th aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Álgebra</td>
            <td>1</td>
            <td>…</td>
          </tr>
          <tr>
            <td colSpan={3}>Sin resultados</td>
          </tr>
        </tbody>
      </table>
    </main>,
  )

const heads = (): string[] => Array.from(document.querySelectorAll<HTMLElement>("thead th")).filter((cell) => cell.style.display !== "none").map((cell) => cell.textContent || cell.getAttribute("aria-label") || "")
const open = async (user: ReturnType<typeof userEvent.setup>) => user.click(document.querySelector<HTMLElement>("[data-columns-menu] button")!)

describe("ColumnsMenu", () => {
  it("el botón sigue pareciendo un botón outline aunque sea disparador de un menú", () => {
    const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")
    mount()
    const button = document.querySelector<HTMLElement>("[data-columns-menu] button")!

    expect(css).toContain(":is([data-slot='button'], [data-slot$='-trigger']):is([data-variant='outline']")
    expect(button.matches(":is([data-slot='button'], [data-slot$='-trigger'])[data-variant='outline']")).toBe(true)
  })

  it("lista las columnas de la tabla y dice cuántas se ven", async () => {
    mount()
    const user = userEvent.setup()
    expect(document.querySelector("[data-columns-menu] button")!.textContent).toBe("Columnas (3)")
    await open(user)
    expect(screen.getAllByRole("menuitemcheckbox").map((item) => item.textContent)).toEqual(["Materia", "Ciclo", "Acciones"])
  })

  it("la columna de casillas no cuenta ni se oculta, y la columna oculta sigue siendo la misma al salir y entrar las casillas", async () => {
    mount()
    const user = userEvent.setup()
    await open(user)
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Ciclo" }))
    expect(heads()).toEqual(["Materia", "Acciones"])

    const head = document.createElement("th")
    head.setAttribute("data-selection-column", "")
    document.querySelector("thead tr")!.prepend(head)
    document.querySelector("tbody tr")!.prepend(document.createElement("td"))
    await waitFor(() => expect(heads()).toEqual(["", "Materia", "Acciones"]))
    expect(document.querySelector("[data-columns-menu] button")!.textContent).toBe("Columnas (2)")
    expect([...document.querySelectorAll<HTMLElement>("tbody tr:first-child td")].map((cell) => cell.style.display)).toEqual(["", "", "none", ""])
  })

  it("oculta y muestra una columna sin tocar las filas de una sola celda, y la última a la vista no se puede ocultar", async () => {
    mount()
    const user = userEvent.setup()
    await open(user)
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Ciclo" }))
    expect(heads()).toEqual(["Materia", "Acciones"])
    expect(document.querySelectorAll<HTMLElement>("tbody tr:first-child td")[1]!.style.display).toBe("none")
    expect(document.querySelector<HTMLElement>("td[colspan]")!.style.display).toBe("")

    await user.click(screen.getByRole("menuitemcheckbox", { name: "Acciones" }))
    expect(heads()).toEqual(["Materia"])
    const last = screen.getByRole("menuitemcheckbox", { name: "Materia" })
    expect(last.getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByRole("menuitemcheckbox", { name: "Ciclo" }).getAttribute("aria-disabled")).toBeNull()
    fireEvent.click(last)
    expect(heads()).toEqual(["Materia"])
    expect(document.querySelector("[data-columns-menu] button")!.textContent).toBe("Columnas (1)")

    await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Mostrar todas" }))
    expect(heads()).toEqual(["Materia", "Ciclo", "Acciones"])
    expect(document.querySelector("[data-columns-menu] button")!.textContent).toBe("Columnas (3)")
  })

  it("si la tabla pierde la única columna que quedaba a la vista, se muestran las demás", async () => {
    mount()
    const user = userEvent.setup()
    await open(user)
    for (const name of ["Materia", "Ciclo"]) await user.click(screen.getByRole("menuitemcheckbox", { name }))
    expect(heads()).toEqual(["Acciones"])

    for (const cell of document.querySelectorAll("thead th:last-child, tbody tr:first-child td:last-child")) cell.remove()
    await waitFor(() => expect(heads()).toEqual(["Materia", "Ciclo"]))
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Ciclo" }))
    expect(heads()).toEqual(["Materia"])
  })

  it("una lista partida en varias tablas con los mismos encabezados se oculta entera; otra tabla distinta no", async () => {
    const table = (heads: string[]) => (
      <table>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head}>{head}</th>
            ))}
          </tr>
        </thead>
      </table>
    )
    render(
      <main>
        <ColumnsMenu />
        {table(["Materia", "Ciclo"])}
        <section>{table(["Materia", "Ciclo"])}</section>
        {table(["Libro", "Autor"])}
      </main>,
    )
    const user = userEvent.setup()
    await open(user)
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Ciclo" }))

    expect(heads()).toEqual(["Materia", "Materia", "Libro", "Autor"])
  })

  it("no se guarda: al volver a montar, todas las columnas se ven", async () => {
    const first = mount()
    const user = userEvent.setup()
    await open(user)
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Materia" }))
    first.unmount()
    mount()
    expect(heads()).toEqual(["Materia", "Ciclo", "Acciones"])
    expect(window.localStorage.length).toBe(0)
  })
})

describe("ColumnsMenu, columna de selección", () => {
  it("las columnas sin título (casillas, acciones) no salen en el menú ni cuentan", async () => {
    render(
      <main>
        <div>
          <ColumnsMenu />
        </div>
        <table>
          <thead>
            <tr>
              <th>
                <button type="button" role="checkbox" aria-checked="false" />
              </th>
              <th>Materia</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td />
              <td>Álgebra</td>
            </tr>
          </tbody>
        </table>
      </main>,
    )
    const user = userEvent.setup()
    await user.click(document.querySelector<HTMLElement>("[data-columns-menu] button")!)
    expect(screen.getAllByRole("menuitemcheckbox").map((item) => item.textContent)).toEqual(["Materia"])
    expect(document.querySelector("[data-columns-menu] button")!.textContent).toBe("Columnas (1)")
  })
})
