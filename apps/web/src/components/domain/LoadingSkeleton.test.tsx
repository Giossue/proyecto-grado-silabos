import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"

const variants = ["table", "academic-structure", "notifications", "cards", "syllabus-cards", "workspace", "syllabus", "review", "documents", "settings"] as const

const all = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector))
const one = (root: ParentNode, selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`No existe ${selector}`)
  return element
}

describe("LoadingSkeleton", () => {
  it.each(variants)("renderiza una superficie accesible para %s", (variant) => {
    const { container } = render(<LoadingSkeleton variant={variant} rows={2} columns={3} mode="schedule" />)

    const status = one(container, '[aria-busy="true"]')

    expect(container.querySelector('[role="status"], [aria-live]')).toBeNull()
    expect(status.textContent).toContain("Cargando contenido")
    expect(all(container, '[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(all(container, "button")).toHaveLength(0)
    expect(all(container, "input")).toHaveLength(0)
  })

  it("respeta el modo de curriculum sin introducir controles enfocables", () => {
    const { container } = render(<LoadingSkeleton variant="academic-structure" mode="curriculum" />)

    expect(one(container, '[data-skeleton="curriculum-canvas"]').classList.contains("h-(--curriculum-canvas-height)")).toBe(true)
    expect(container.querySelector(".bg-muted.inline-flex")).toBeNull()
    expect(all(container, '[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(all(container, "button")).toHaveLength(0)
  })

  it("muestra las tarjetas de sílabo sin indicadores", () => {
    const { container } = render(<LoadingSkeleton variant="syllabus-cards" rows={2} />)

    expect(all(container, '[data-skeleton="syllabus-card"]')).toHaveLength(2)
    expect(container.querySelector('[data-skeleton="metrics"]')).toBeNull()
  })

  it("muestra los avisos por correo en una tarjeta y el dibujo del asistente en la suya", () => {
    const notices = render(<LoadingSkeleton variant="settings" settingsSection="notices" />).container
    const assistant = render(<LoadingSkeleton variant="settings" settingsSection="assistant" />).container

    expect(all(notices, '[data-settings-section="notices"]')).toHaveLength(1)
    expect(notices.querySelector('[data-skeleton="settings-assistant-flow"], [data-skeleton="settings-field"]')).toBeNull()
    expect(assistant.querySelector('[data-settings-section="assistant"] [data-skeleton="settings-assistant-flow"]')).not.toBeNull()
  })

  it("las tarjetas de sílabo llevan la paginación de la pantalla", () => {
    expect(render(<LoadingSkeleton variant="syllabus-cards" rows={2} />).container.querySelector('[data-skeleton="table-pagination"]')).not.toBeNull()
  })

  it("la barra de una lista lleva el buscador, «Filtros» al lado y «Columnas» al final, sin repetir un bloque por filtro", () => {
    const toolbar = one(render(<LoadingSkeleton columns={4} filters rows={2} />).container, '[data-skeleton="list-toolbar"]')

    expect(toolbar.firstElementChild!.classList.contains("sm:max-w-96")).toBe(true)
    expect(Array.from(toolbar.children).slice(1).map((item) => item.getAttribute("data-skeleton"))).toEqual(["list-filters", "list-columns"])
    expect(one(toolbar, '[data-skeleton="list-columns"]').classList.contains("lg:ml-auto")).toBe(true)

    const selectable = one(render(<LoadingSkeleton columns={4} filters selection rows={2} />).container, '[data-skeleton="list-toolbar"]')
    expect(Array.from(selectable.children).slice(1).map((item) => item.getAttribute("data-skeleton"))).toEqual(["list-filters", "list-selection", "list-columns"])
  })

  it("si solo hay orden, «Filtros» sale únicamente en celular", () => {
    const { container } = render(<LoadingSkeleton columns={4} filters="mobile" />)

    expect(one(container, '[data-skeleton="list-filters"]').classList.contains("sm:hidden")).toBe(true)
  })

  it("sin buscador no dibuja la barra, y el título de grupo, la malla y la paginación salen solo si la pantalla los tiene", () => {
    const { container, rerender } = render(<LoadingSkeleton columns={2} search={false} />)

    expect(container.querySelector('[data-skeleton="list-toolbar"], [data-skeleton="table-heading"], [data-skeleton="malla-selector"]')).toBeNull()
    expect(container.querySelector('[data-skeleton="table-pagination"]')).not.toBeNull()

    rerender(<LoadingSkeleton columns={2} heading="section" malla pagination={false} />)

    expect(container.querySelector('[data-skeleton="table-heading"]')).not.toBeNull()
    expect(one(container, '[data-skeleton="malla-selector"]').nextElementSibling!.getAttribute("data-skeleton")).toBe("list-toolbar")
    expect(container.querySelector('[data-skeleton="table-pagination"]')).toBeNull()
  })

  it("como en la tabla real, los estados van a la izquierda, las cantidades al centro, los montos a la derecha y las filas alternan el fondo", () => {
    const { container } = render(<LoadingSkeleton rows={2} columns={4} numbers={[2]} centered={[3]} badges={[4]} />)
    const [first, second] = all(container, '[data-skeleton="table-row"]')

    expect(first!.children).toHaveLength(4)
    expect(one(first!, '[data-skeleton="table-badge"]').classList.contains("mx-auto")).toBe(false)
    expect(one(first!.children[1]!, '[data-slot="skeleton"]').classList.contains("ml-auto")).toBe(true)
    expect(one(first!.children[2]!, '[data-slot="skeleton"]').classList.contains("mx-auto")).toBe(true)
    expect(first!.classList.contains("bg-muted")).toBe(false)
    expect(second!.classList.contains("bg-muted")).toBe(true)
  })

  it("la última columna lleva tantos botones como la tabla", () => {
    const { container } = render(<LoadingSkeleton rows={1} columns={4} actions={3} />)

    expect(all(container, '[data-skeleton="table-action"]')).toHaveLength(3)
    expect(render(<LoadingSkeleton rows={1} columns={4} />).container.querySelector('[data-skeleton="table-action"]')).toBeNull()
  })

  it("en celular cada fila es una tarjeta con su título, sus líneas y sus datos", () => {
    const card = one(render(<LoadingSkeleton rows={1} columns={4} cardLines={2} cardFields={1} />).container, '[data-skeleton="table-card"]')

    expect(card.children).toHaveLength(2)
    expect(card.firstElementChild!.children).toHaveLength(3)
  })

  it("los avisos por correo cargan con un interruptor por aviso, sin botón de guardar", () => {
    const { container } = render(<LoadingSkeleton variant="settings" settingsSection="email" rows={2} />)

    expect(all(container, '[data-skeleton="settings-email-option"]')).toHaveLength(2)
    expect(all(container, '[data-slot="skeleton"]')).toHaveLength(5)
  })
})
