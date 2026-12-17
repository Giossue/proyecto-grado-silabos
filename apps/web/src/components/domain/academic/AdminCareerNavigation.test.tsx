import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AdminCareerBackLink, AdminCareerTabs } from "@/components/domain/academic/AdminCareerNavigation"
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
  it("abierta desde su facultad, vuelve a su ventana y las pestañas lo recuerdan", async () => {
    mount("/admin/facultades-y-carreras/carreras/sw/datos?facultad=f1")

    expect(screen.getByRole("link", { name: "Volver a facultades" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/facultades?facultad=f1")
    await openCurriculum()
    expect(navigation.push).toHaveBeenLastCalledWith("/admin/facultades-y-carreras/carreras/sw/malla?facultad=f1")
  })

  it("abierta desde «Carreras», vuelve a la lista", async () => {
    mount("/admin/facultades-y-carreras/carreras/sw/datos")

    expect(screen.getByRole("link", { name: "Volver a carreras" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras")
    await openCurriculum()
    expect(navigation.push).toHaveBeenLastCalledWith("/admin/facultades-y-carreras/carreras/sw/malla")
  })
})
