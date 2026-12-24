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

describe("menú lateral de Administración: el asistente", () => {
  it.each([
    ["/admin/asistente/gasto", "Gasto"],
    ["/admin/asistente/uso", "Uso por carrera"],
    ["/admin/asistente/uso/carreras/SW/docentes", "Uso por carrera"],
    ["/admin/asistente/uso/docentes/teacher-1", "Uso por carrera"],
  ])("en %s «Asistente IA» está desplegado y marca «%s»", (path, current) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(administrator)} /></SidebarProvider>)

    expect(screen.getByRole("button", { name: "Asistente IA" }).getAttribute("aria-expanded")).toBe("true")
    expect([...document.querySelectorAll('[data-sidebar="menu-sub-button"][data-active]')].map((item) => item.textContent)).toEqual([current])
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

describe("menú lateral de Docente", () => {
  it.each([
    ["/docente/mis-silabos", "Vigentes"],
    ["/docente/mis-silabos/silabo-1", "Vigentes"],
    ["/docente/historial", "Historial"],
    ["/docente/historial/software", "Historial"],
  ])("en %s «Mis sílabos» está desplegado y marca «%s»", (path, current) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor({ active_role: { code: "docente" } } as unknown as Session)} /></SidebarProvider>)

    expect(screen.getByRole("button", { name: "Mis sílabos" }).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Inicio", "Vigentes", "Historial"])
    expect([...document.querySelectorAll('[data-sidebar="menu-sub-button"][data-active]')].map((item) => item.textContent)).toEqual([current])
  })
})

describe("menú lateral de Biblioteca", () => {
  const librarian = { active_role: { code: "bibliotecario" } } as unknown as Session

  it.each([
    ["/biblioteca/revision/cola", "Cola de revisión"],
    ["/biblioteca/revision/cola/revision-1", "Cola de revisión"],
    ["/biblioteca/revision/historial", "Historial"],
  ])("en %s «Revisiones» está desplegado y marca «%s»", (path, current) => {
    navigation.reset(path)
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(librarian)} /></SidebarProvider>)

    expect(screen.getByRole("button", { name: "Revisiones" }).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Inicio", "Cola de revisión", "Historial"])
    expect([...document.querySelectorAll('[data-sidebar="menu-sub-button"][data-active]')].map((item) => item.textContent)).toEqual([current])
  })
})

describe("punto rojo de lo pendiente", () => {
  const as = (code: string) => ({ active_role: { code } }) as unknown as Session

  it.each([["coordinador", "Revisión de sílabos", "Cola de revisión"], ["bibliotecario", "Revisiones", "Cola de revisión"], ["docente", "Mis sílabos", "Vigentes"]] as const)(
    "%s con algo pendiente: lo marca en %s y en %s, y solo ahí",
    (code, section, screenName) => {
      const items = mainNavItemsFor(as(code), { roles: [code] })
      expect(items.filter((item) => item.pending).map((item) => item.title)).toEqual([section])
      expect(items.find((item) => item.title === section)?.items?.filter((child) => child.pending).map((child) => child.title)).toEqual([screenName])
    },
  )

  it.each(["administrador", "coordinador", "docente", "bibliotecario"])("%s: «Inicio» va primero, en su propia pantalla y sin punto rojo", (code) => {
    const [first] = mainNavItemsFor(as(code), { roles: [code], documents_missing: true })
    const area = { administrador: "admin", coordinador: "coordinacion", docente: "docente", bibliotecario: "biblioteca" }[code]
    expect(first).toMatchObject({ title: "Inicio", href: `/${area}/inicio` })
    expect(first?.pending).toBeUndefined()
  })

  it("si a la carrera le falta un documento obligatorio, lo marca en «Documentos de apoyo», también junto a la cola", () => {
    const marked = (roles: string[]) =>
      mainNavItemsFor(as("coordinador"), { roles, documents_missing: true }).filter((item) => item.pending).map((item) => [item.title, item.items?.filter((child) => child.pending).map((child) => child.title)])

    expect(marked([])).toEqual([["Proyecto de carrera", ["Documentos de apoyo"]]])
    expect(marked(["coordinador"])).toEqual([["Revisión de sílabos", ["Cola de revisión"]], ["Proyecto de carrera", ["Documentos de apoyo"]]])
  })

  it("si a Administración le falta un documento institucional obligatorio, lo marca en «Documentos de apoyo» y en nada más", () => {
    const items = mainNavItemsFor(as("administrador"), { roles: [], documents_missing: true })
    expect(items.filter((item) => item.pending).map((item) => item.title)).toEqual(["Documentos de apoyo"])
  })

  it("sin pendientes, o con pendientes de otro rol, no marca nada", () => {
    expect(mainNavItemsFor(as("coordinador"), { roles: [], documents_missing: false }).some((item) => item.pending)).toBe(false)
    expect(mainNavItemsFor(as("coordinador"), { roles: ["docente"] }).some((item) => item.pending)).toBe(false)
    expect(mainNavItemsFor(as("administrador"), { roles: [], documents_missing: false }).some((item) => item.pending)).toBe(false)
    expect(mainNavItemsFor(as("docente"), { roles: [], documents_missing: true }).some((item) => item.pending)).toBe(false)
  })

  it("el punto avisa también a quien usa lector de pantalla", () => {
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(as("coordinador"), { roles: ["coordinador"] })} /></SidebarProvider>)
    expect(screen.getAllByText("Tiene pendientes.", { exact: false }).length).toBeGreaterThan(0)
  })

  it("con el punto, el ícono de la opción abierta también se pinta en rojo", () => {
    renderWithProviders(<SidebarProvider><NavMain items={mainNavItemsFor(as("coordinador"), { roles: ["coordinador"] })} /></SidebarProvider>)
    const icons = [...document.querySelectorAll("[data-pending-icon]")]
    expect(icons.length).toBeGreaterThan(0)
    for (const icon of icons) expect(icon).toHaveClass("in-data-active:text-sidebar-active-icon")
  })
})
