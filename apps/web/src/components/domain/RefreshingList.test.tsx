import { render, screen } from "@testing-library/react"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { RefreshingList } from "@/components/domain/RefreshingList"

describe("lista que se actualiza", () => {
  it("mientras llegan los datos nuevos se atenúa, pero solo si tarda más de 200 ms", () => {
    const { rerender } = render(<RefreshingList busy><p>Filas</p></RefreshingList>)
    const zone = screen.getByText("Filas").parentElement!
    expect(zone).toHaveAttribute("aria-busy", "true")
    expect(zone).toHaveClass("opacity-50", "delay-200")
    rerender(<RefreshingList busy={false}><p>Filas</p></RefreshingList>)
    expect(zone).not.toHaveAttribute("aria-busy")
    expect(zone).not.toHaveClass("opacity-50")
  })

  it("toda lista paginada que conserva los datos anteriores avisa que está buscando", () => {
    const silent = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
      .filter((path) => {
        const source = readFileSync(join("src", path), "utf8")
        return source.includes("placeholderData: keepPreviousData") && source.includes("<TablePagination") && !source.includes("<RefreshingList")
      })
    expect(silent).toEqual([])
  })
})
