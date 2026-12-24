import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"

describe("esqueletos de paneles, ajustes y estructura académica", () => {
  it("dibuja el perfil solo para consulta: su título y 2 campos, sin guardar ni flecha de acordeón", () => {
    const { container } = render(<LoadingSkeleton variant="settings" settingsSection="profile" />)

    expect(container.querySelectorAll('[data-skeleton="settings-field"]')).toHaveLength(2)
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(5)
    expect(container.querySelector('[data-skeleton="settings-accordion-item"]')).toBeNull()
  })

  it("dibuja la malla por niveles con sus materias, sin controles enfocables", () => {
    const { container } = render(<LoadingSkeleton variant="academic-structure" mode="curriculum" />)

    expect(container.querySelectorAll('[data-skeleton="curriculum-level"]').length).toBeGreaterThan(1)
    expect(container.querySelectorAll('[data-skeleton="curriculum-subject"]').length).toBeGreaterThan(1)
    expect(container.querySelector("button")).toBeNull()
    // Like the page: the malla selector sits over the canvas, and zoom, help and legend make five canvas buttons.
    const board = container.querySelector('[data-skeleton="curriculum-board"]')!
    const canvas = container.querySelector('[data-skeleton="curriculum-canvas"]')!
    expect(canvas.parentElement!.previousElementSibling!.getAttribute("data-skeleton")).toBe("curriculum-selector")
    expect(board.querySelectorAll('[data-skeleton="curriculum-level"]').length).toBeGreaterThan(1)
    expect(container.querySelector('[data-skeleton="curriculum-controls"]')!.children).toHaveLength(5)
    // The malla has no floating legend: it opens from the canvas buttons.
    expect(container.querySelector(".top-3.right-3")).toBeNull()
  })

  it.each([
    ["schedule", "scheduled-subjects", true],
    ["teachers", "teachers", false],
  ] as const)("dibuja la tabla del modo %s con su barra", (mode, marker, selection) => {
    const { container } = render(<LoadingSkeleton variant="academic-structure" mode={mode} rows={2} />)

    expect(container.querySelector(`[data-skeleton="${marker}"] [data-skeleton="list-filters"]`)).not.toBeNull()
    expect(container.querySelector('[data-skeleton="list-selection"]') !== null).toBe(selection)
  })

  it("en materias y asignaciones el desplegable de malla va sobre la búsqueda; en docentes no hay", () => {
    const schedule = render(<LoadingSkeleton variant="academic-structure" mode="schedule" rows={2} />)
    const marker = schedule.container.querySelector('[data-skeleton="scheduled-subjects"]')!
    expect(marker.firstElementChild!.getAttribute("data-skeleton")).toBe("malla-selector")
    expect(marker.querySelector('[data-skeleton="list-toolbar"]')).not.toBeNull()
    schedule.unmount()

    const teachers = render(<LoadingSkeleton variant="academic-structure" mode="teachers" rows={2} />)
    expect(teachers.container.querySelector('[data-skeleton="malla-selector"]')).toBeNull()
  })
})
