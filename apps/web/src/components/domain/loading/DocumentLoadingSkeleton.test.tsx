import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { DocumentLoadingSkeleton } from "@/components/domain/loading/DocumentLoadingSkeleton"

const one = (root: ParentNode, selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`No existe ${selector}`)
  return element
}

describe("DocumentLoadingSkeleton", () => {
  it.each(["syllabus", "review", "documents"] as const)("mantiene las superficies de %s sin controles ni anuncios adicionales", (variant) => {
    const { container } = render(<DocumentLoadingSkeleton variant={variant} />)

    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(container.querySelector('button, input, textarea, select, a, [tabindex], [role="status"]')).toBeNull()
  })

  it("imita el formulario: la lista de secciones a todo el ancho, una tarjeta con campos y el botón Siguiente debajo", () => {
    const { container } = render(<DocumentLoadingSkeleton variant="syllabus" />)
    const tabs = one(container, '[data-skeleton="syllabus-tabs"]')
    const card = one(container, '[data-skeleton="syllabus-section"]')

    expect(tabs.classList.contains("w-full")).toBe(true)
    expect(tabs.children.length).toBeGreaterThan(5)
    expect(card.querySelectorAll('[data-skeleton="syllabus-field"]').length).toBeGreaterThan(1)
    expect(card.querySelector('[data-skeleton="syllabus-nav"]')).toBeNull()
    expect(one(container, '[data-skeleton="syllabus-nav"]').previousElementSibling).toBe(card)
  })

  it("en biblioteca muestra las tablas de la bibliografía", () => {
    const { container } = render(<DocumentLoadingSkeleton variant="review" />)

    expect(container.querySelector('[data-skeleton="library-bibliography"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-skeleton="review-section"]')).toHaveLength(2)
  })

  it("el PDF del sílabo carga como la única línea de estado de la pantalla", () => {
    const { container } = render(<DocumentLoadingSkeleton variant="documents" />)

    expect(container.querySelector('[data-skeleton="document-status"]')).not.toBeNull()
    expect(container.querySelector('[data-skeleton="table-row"]')).toBeNull()
  })
})
