import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Session } from "@/api/session"
import { NavMain } from "@/components/NavMain"
import { SidebarProvider } from "@ueb-development/ui-core/components/sidebar"
import { mainNavItemsFor } from "@/composables/useMainNavItems"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

const administrator = { active_role: { code: "administrador" } } as unknown as Session

describe("menú lateral de Administración", () => {
  beforeEach(() => navigation.reset("/admin/periodos"))

  it.each([
    "/admin/facultades-y-carreras/carreras/sw/malla",
    "/admin/facultades-y-carreras/carreras/sw/proyecto-carrera/sw-9/sw-101",
    "/admin/facultades-y-carreras/carreras",
  ])("en %s «Facultades y carreras» está desplegado y marca «Carreras»", (path) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(administrator)} /></SidebarProvider>)

    const active = [...document.querySelectorAll('[data-sidebar="menu-button"][data-active]')].map((item) => item.textContent)
    expect(active).toEqual(["Facultades y carreras"])
    expect(screen.getByRole("button", { name: "Facultades y carreras" }).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByRole("link", { name: "Facultades" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/facultades")
    expect([...document.querySelectorAll('[data-sidebar="menu-sub-button"][data-active]')].map((item) => item.textContent)).toEqual(["Carreras"])
  })

  it("en la pantalla de Facultades marca «Facultades»", () => {
    navigation.reset("/admin/facultades-y-carreras/facultades")
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(administrator)} /></SidebarProvider>)

    expect(screen.getAllByRole("link", { current: "page" }).map((link) => link.textContent)).toEqual(["Facultades"])
  })
})

describe("menú lateral de Coordinación", () => {
  const coordinator = { active_role: { code: "coordinador" } } as unknown as Session

  it.each([
    ["/coordinacion/revision/cola", "Cola de revisión"],
    ["/coordinacion/revision/seguimiento", "Seguimiento"],
    ["/coordinacion/revision/historial", "Historial"],
  ])("en %s «Revisión de sílabos» está desplegado y marca «%s»", (path, current) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(coordinator)} /></SidebarProvider>)

    expect(screen.getByRole("button", { name: "Revisión de sílabos" }).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getAllByRole("link", { current: "page" }).map((link) => link.textContent)).toEqual([current])
  })
})

describe("menú lateral de Docente y Biblioteca", () => {
  it.each([
    ["docente", "/docente/mis-silabos", ["Mis sílabos", "Historial"], "Mis sílabos"],
    ["docente", "/docente/historial/software", ["Mis sílabos", "Historial"], "Historial"],
    ["bibliotecario", "/biblioteca/revisiones", ["Revisiones de biblioteca", "Historial"], "Revisiones de biblioteca"],
    ["bibliotecario", "/biblioteca/historial", ["Revisiones de biblioteca", "Historial"], "Historial"],
  ])("el rol %s en %s ve %j y marca «%s»", (code, path, links, current) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor({ active_role: { code } } as unknown as Session)} /></SidebarProvider>)

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(links)
    expect([...document.querySelectorAll('[data-sidebar="menu-button"][data-active]')].map((item) => item.textContent)).toEqual([current])
  })
})
