import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AdminCareerBackLink, AdminCareerTabs } from "@/components/domain/academic/AdminCareerNavigation"
import { facultyWindowToOpen, rememberCareerOrigin } from "@/lib/facultyWindow"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

const mount = (address: string) => {
  navigation.reset(address)
  renderWithProviders(
    <>
      <AdminCareerBackLink />
      <AdminCareerTabs careerCode="sw" current="data" />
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
})
