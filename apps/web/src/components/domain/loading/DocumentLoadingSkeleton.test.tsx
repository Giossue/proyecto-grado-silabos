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

  it("imita el formulario: una tarjeta con los pasos arriba y los campos debajo, y el botón Siguiente fuera", () => {
    const { container } = render(<DocumentLoadingSkeleton variant="syllabus" />)
    const steps = one(container, '[data-skeleton="syllabus-steps"]')
    const card = one(container, '[data-skeleton="syllabus-card"]')

    expect(steps.parentElement).toBe(card)
    expect(steps.classList.contains("w-full")).toBe(true)
    expect(steps.querySelectorAll('[data-skeleton="syllabus-step"]')).toHaveLength(5)
    expect(steps.nextElementSibling).toBe(one(container, '[data-skeleton="syllabus-section"]'))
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
