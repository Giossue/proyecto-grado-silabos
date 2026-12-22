import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import NotFound from "@/app/not-found"
import { paths } from "@/lib/routes"

describe("página 404", () => {
  it("es la de /error-404 de la plantilla de la UEB: azul noche, cuadrícula, logo grande, 404 en blanco y volver al inicio", () => {
    render(<NotFound />)
    const main = screen.getByRole("main")

    expect(main).toHaveAttribute("id", "contenido")
    expect(main).toHaveClass("bg-(--brand-blue)", "min-h-dvh")
    expect(main).not.toHaveClass("bg-sidebar")
    expect([...main.querySelectorAll('[data-slot="grid-shape"] img')].map((image) => image.getAttribute("src"))).toEqual(["/grid-shape.svg", "/grid-shape.svg"])
    const logo = screen.getByRole("img", { name: "Universidad Estatal de Bolívar" })
    expect(logo.getAttribute("src")).toContain("logo-ueb-blanco.png")
    expect(logo).toHaveClass("mx-auto", "h-auto", "w-full")
    expect(screen.getByRole("heading", { level: 1, name: "404 Página no encontrada" })).toHaveClass("text-white")
    expect(main.querySelector('p[aria-hidden="true"]')?.textContent?.trim()).toBe("Página no encontrada")
    const back = screen.getByRole("link", { name: "Volver al inicio" })
    expect(back).toHaveAttribute("href", paths.dashboard)
    expect(back).toHaveClass("rounded-lg", "bg-destructive", "px-5", "py-3.5", "text-sm", "text-white")
    expect(main.textContent).toContain(`Copyright © ${new Date().getFullYear()} Derechos Reservados Universidad Estatal de Bolívar`)
  })
})
