import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AdminCareerBackLink, AdminCareerSwitcher } from "@/components/domain/academic/AdminCareerNavigation"
import { PageFrame } from "@/components/domain/PageFrame"
import { facultyWindowToOpen, rememberCareerOrigin } from "@/lib/facultyWindow"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

const mount = (address: string) => {
  navigation.reset(address)
  renderWithProviders(
    <>
      <AdminCareerBackLink />
      <AdminCareerSwitcher careerCode="sw" current="data" />
    </>,
  )
}

const openCurriculum = async (): Promise<void> => {
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Malla" }), { button: 0 })
  await flush()
}

describe("navegación de una carrera en Administración", () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.history.replaceState(null, "")
  })

  it("abierta desde su facultad, «Volver» regresa a Facultades y pide abrir su ventana", async () => {
    rememberCareerOrigin("f1")
    mount("/admin/facultades-y-carreras/carreras/sw/datos")

    const back = screen.getByRole("link", { name: "Volver a facultades" })
    expect(back.getAttribute("href")).toBe("/admin/facultades-y-carreras/facultades")
    await openCurriculum()
    expect(navigation.push).toHaveBeenLastCalledWith("/admin/facultades-y-carreras/carreras/sw/malla")
    back.addEventListener("click", (event) => event.preventDefault())
    fireEvent.click(back)
    expect(facultyWindowToOpen()).toBe("f1")
  })

  it("abierta desde «Carreras», vuelve a la lista", () => {
    mount("/admin/facultades-y-carreras/carreras/sw/datos")

    expect(screen.getByRole("link", { name: "Volver a carreras" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras")
  })

  it.each([
    ["la centra si queda fuera de la vista", { left: 700, width: 150 }, 580],
    ["no se mueve si ya se ve entera", { left: 20, width: 100 }, 0],
  ])("si las pestañas no caben, como en tableta, se deslizan de lado; la abierta: %s", (_case, tab, moved) => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const { left, width } = this.hasAttribute("data-career-strip") ? { left: 0, width: 390 } : tab
      return { left, width, right: left + width } as DOMRect
    })
    mount("/admin/facultades-y-carreras/carreras/sw/datos")
    const strip = document.querySelector<HTMLElement>("[data-career-strip]")!

    expect(strip).toHaveClass("overflow-x-auto")
    expect(strip.scrollLeft).toBe(moved)
    rect.mockRestore()
  })

  it("las pestañas van entre «Volver» y el título, y los botones quedan junto al título", () => {
    navigation.reset("/admin/facultades-y-carreras/carreras/sw/datos")
    renderWithProviders(
      <PageFrame title="Datos de Software" eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerSwitcher careerCode="sw" current="data" />} actions={<button type="button">Editar datos</button>}>
        contenido
      </PageFrame>,
    )

    const inOrder = [
      screen.getByRole("link", { name: "Volver a carreras" }),
      screen.getByRole("tablist", { name: "Trabajo de la carrera" }),
      screen.getByRole("heading", { level: 1 }),
      screen.getByRole("button", { name: "Editar datos" }),
    ]
    for (const [index, item] of inOrder.slice(1).entries()) expect(inOrder[index]!.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole("combobox")).toBeNull()
  })

  it("en celular son un desplegable entre «Volver» y el título, que lleva a la pantalla que se elija", async () => {
    const media = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("width < 40rem"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
    const user = userEvent.setup()
    navigation.reset("/admin/facultades-y-carreras/carreras/sw/datos")
    renderWithProviders(
      <PageFrame title="Datos de Software" eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerSwitcher careerCode="sw" current="data" />}>
        contenido
      </PageFrame>,
    )

    expect(screen.queryByRole("tablist")).toBeNull()
    const picker = screen.getByRole("combobox", { name: "Trabajo de la carrera" })
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    expect(screen.getByRole("link", { name: "Volver a carreras" }).compareDocumentPosition(picker) & following).toBeTruthy()
    expect(picker.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & following).toBeTruthy()
    expect(picker).toHaveTextContent("Datos")
    await user.click(picker)
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Datos", "Malla", "Materias y paralelos", "Docentes", "Banco de opciones", "Documentos de apoyo"])
    await user.click(screen.getByRole("option", { name: "Docentes" }))
    expect(navigation.push).toHaveBeenLastCalledWith("/admin/facultades-y-carreras/carreras/sw/docentes")
    media.mockRestore()
  })
})
