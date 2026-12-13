import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getSession } from "@/api/session"
import { getTemplate } from "@/api/template"
import { templateEditorState } from "@/state/templateEditor"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"
import AdminTemplatePage from "./AdminTemplatePage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/template", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/template")>()),
  getTemplate: vi.fn(),
}))

const body = (): HTMLElement => document.body

describe("AdminTemplatePage mientras carga", () => {
  beforeEach(() => {
    vi.mocked(getSession).mockResolvedValue({
      user: { id: "admin-1", name: "Administración", email: "admin@ueb.edu.ec", email_verified: true, can_edit_identity: true },
      active_role: { id: "role-1", code: "administrador", career_id: null, career_name: null },
      available_roles: [],
    } as never)
    vi.mocked(getTemplate).mockReset().mockReturnValue(new Promise(() => {}))
  })
  afterEach(() => {
    templateEditorState.setOpen(false)
  })

  it("al recargar en el constructor («/formulario») el esqueleto es el del constructor, sin menú lateral ni hoja", async () => {
    navigation.reset("/admin/plantilla-silabo/formulario")
    const view = renderWithProviders(<AdminTemplatePage />)

    const skeleton = body().querySelector('[data-skeleton="template-builder"]')
    expect(skeleton).not.toBeNull()
    expect(skeleton!.querySelector('[data-skeleton="template-builder-topbar"]')).not.toBeNull()
    expect(skeleton!.querySelectorAll('[data-skeleton="template-builder-section"]').length).toBeGreaterThan(1)
    expect(body().querySelector('[data-skeleton="preview-sheet"]')).toBeNull()
    expect(templateEditorState.open.value).toBe(true)

    view.unmount()
    expect(templateEditorState.open.value).toBe(false)
  })

  it("al recargar en «Documento» el esqueleto es el de la hoja, sin la barra del constructor ni las tarjetas", async () => {
    navigation.reset("/admin/plantilla-silabo/documento")
    renderWithProviders(<AdminTemplatePage />)

    expect(body().querySelector('[data-skeleton="template-builder-document"]')).not.toBeNull()
    expect(body().querySelector('[data-skeleton="template-builder-topbar"], [data-skeleton="template-builder-section"]')).toBeNull()
    expect(templateEditorState.open.value).toBe(true)
    expect(templateEditorState.documentOpen.value).toBe(true)
  })

  it("sin «/formulario» sigue el esqueleto de la hoja, con el menú lateral", async () => {
    navigation.reset("/admin/plantilla-silabo")
    renderWithProviders(<AdminTemplatePage />)

    expect(body().querySelector('[data-skeleton="template-builder"]')).toBeNull()
    expect(templateEditorState.open.value).toBe(false)
  })
})
