import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ProcessLockAlert } from "@/components/domain/ProcessLockAlert"
import { paths } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

afterEach(() => sessionState.clear())

const signIn = (code: "administrador" | "coordinador") =>
  sessionState.replace({
    user: { id: "user-1", name: "Usuario", email: "u@ueb.edu.ec", email_verified: true, can_edit_identity: false },
    active_role: { id: "role-1", code, career_id: code === "coordinador" ? "career-1" : null, career_name: code === "coordinador" ? "Software" : null },
    available_roles: [],
  })

describe("ProcessLockAlert", () => {
  it("avisa a Coordinación en una línea corta, sin período, fecha ni enlace, porque solo Administración reanuda", () => {
    signIn("coordinador")
    const { container } = renderWithProviders(<ProcessLockAlert lock={{ scope: "convocation", period: "2026-I", delivery_on: "2026-10-30" }} />)

    expect(container.textContent).toContain("Edición bloqueada")
    expect(container.textContent).not.toContain("2026-I")
    expect(container.textContent).not.toContain("30 de octubre")
    expect(container.textContent).toContain("Podrá editar cuando Administración reanude el proceso de sílabos")
    expect(screen.queryByRole("link")).toBeNull()
  })

  it.each([
    ["process", "Pause el proceso para editar"],
    ["convocation", "Reanude el proceso para editar"],
  ] as const)("a Administración le dice qué hacer con el bloqueo %s y la envía a Periodos académicos", (scope, summary) => {
    signIn("administrador")
    const { container } = renderWithProviders(<ProcessLockAlert lock={{ scope, period: "2026-I", delivery_on: null }} />)

    expect(container.textContent).toContain(summary)
    expect(screen.getByRole("link").getAttribute("href")).toBe(paths.admin.convocations)
  })

  it("explica en un detalle que la pausa es de Administración y qué pasa después", async () => {
    signIn("coordinador")
    const user = userEvent.setup()
    renderWithProviders(<ProcessLockAlert lock={{ scope: "convocation", period: "2026-I", delivery_on: "2026-10-30" }} />)

    await user.click(screen.getByRole("button", { name: "¿Por qué?" }))

    expect(document.body.textContent).toContain("Administración pausó el proceso de sílabos")
    expect(document.body.textContent).toContain("volverán a Borrador")
    expect(document.body.textContent).not.toContain("su carrera está")
  })

  it("sirve también para avisos propios sin acción ni detalle", () => {
    const { container } = renderWithProviders(<ProcessLockAlert title="Edición no disponible" message="El proceso de sílabos está en pausa" hideAction />)

    expect(container.textContent).toContain("Edición no disponible")
    expect(container.textContent).toContain("El proceso de sílabos está en pausa")
    expect(screen.queryByRole("link")).toBeNull()
    expect(container.textContent).not.toContain("¿Por qué?")
  })

  it.each([true, false])("en el tema oscuro el fondo del aviso deja leer sus enlaces con contraste AA (banda: %s)", (banner) => {
    signIn("administrador")
    const { container } = renderWithProviders(<ProcessLockAlert banner={banner} lock={{ scope: "process", period: "2026-I", delivery_on: null }} />)
    const box = screen.getByRole("link").closest(".bg-accent")!

    expect(container.contains(box)).toBe(true)
    expect(box.className.split(" ")).toContain("dark:bg-primary/20")
    expect(box.className).not.toContain("dark:bg-primary/25")
  })

  it("mantiene el mensaje genérico cuando el servidor no envía el detalle", () => {
    signIn("coordinador")
    const { container } = renderWithProviders(<ProcessLockAlert />)

    expect(container.textContent).toContain("Edición bloqueada")
    expect(container.textContent).not.toContain("¿Por qué?")
  })
})
