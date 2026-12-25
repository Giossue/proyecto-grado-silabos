import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getManagedUsers, updateManagedUser, type ManagedUser, type ManagedUsersResponse } from "@/api/admin-users"
import { getSession, type Session } from "@/api/session"
import AdminUsersPage from "./AdminUsersPage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/admin-users", async (importOriginal) => ({ ...(await importOriginal<object>()), getManagedUsers: vi.fn(), updateManagedUser: vi.fn() }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/components/domain/ImportSpreadsheetMenu", () => ({ ImportSpreadsheetMenu: () => null }))
vi.mock("@/components/domain/identity/ManagedUserDialog", () => ({ ManagedUserDialog: () => null }))

const user: ManagedUser = {
  id: "u1",
  nombre: "Ana Pérez",
  correo_electronico: "ana@ueb.edu.ec",
  cedula: null,
  active: true,
  pending_activation: false,
  invitation_expired: false,
  roles: [{ id: "r1", code: "docente", name: "Docente", career_name: "Software" }],
  careers: ["Software"],
  assignments: [],
}

const response = (users: ManagedUser[]): ManagedUsersResponse => ({
  users: { data: users, current_page: 1, last_page: 1, per_page: 15, from: 1, to: 1, total: 1 },
  filters: { q: null, status: null, role: null, career: null },
  roles: [],
  careers: [],
})

const session = { active_role: { code: "administrador" }, user: { id: "admin" } } as Session

const cells = (): HTMLTableCellElement[] => [...document.body.querySelectorAll<HTMLTableCellElement>("tbody td")]

describe("AdminUsersPage", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    navigation.reset("/admin/usuarios")
    vi.mocked(getSession).mockResolvedValue(session)
  })

  it.each([
    ["admin", 1],
    ["u1", 0],
  ])("al guardar la cuenta %s vuelve a leer la sesión %i vez, para ofrecer enseguida los roles propios", async (id, reads) => {
    const account = { ...user, id, cedula: "0102030400" }
    vi.mocked(getManagedUsers).mockResolvedValue(response([account]))
    vi.mocked(updateManagedUser).mockResolvedValue({ message: "Cuenta actualizada" })
    renderWithProviders(<AdminUsersPage />)
    await flush()
    fireEvent.click(document.body.querySelector("tbody tr")!)
    await flush()
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    await flush()
    fireEvent.change(document.body.querySelector(`#managed-edit-cedula-${id}`)!, { target: { value: "1710034065" } })
    await flush()
    const [sessions, lists] = [vi.mocked(getSession).mock.calls.length, vi.mocked(getManagedUsers).mock.calls.length]
    fireEvent.submit(document.body.querySelector("form:has([id^=managed-edit])")!)
    await flush()

    expect(updateManagedUser).toHaveBeenCalledWith(id, expect.objectContaining({ cedula: "1710034065" }))
    const listReads = vi.mocked(getManagedUsers).mock.calls.length - lists
    expect(vi.mocked(getSession).mock.calls.length - sessions - listReads).toBe(reads)
  })

  it("en móvil muestra el estado junto al correo y oculta la celda de Estado", async () => {
    vi.mocked(getManagedUsers).mockResolvedValue(response([user]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    const row = cells()
    const mobileBadge = [...row[0]!.querySelectorAll(".sm\\:hidden")].find((item) => item.textContent === row[4]!.textContent)
    expect(row[0]!.textContent).toContain("ana@ueb.edu.ec")
    expect(mobileBadge).not.toBeNull()
    expect(mobileBadge!.textContent).toBe(row[4]!.textContent)
    expect(row[4]!.dataset.cardHide).toBe("true")
    expect(row[1]!.textContent).toBe("ana@ueb.edu.ec")
    expect(row[1]!.dataset.cardHide).toBe("true")
    expect(row).toHaveLength(5)
  })

  it("en móvil une rol y carrera en una línea, y sin carrera muestra solo el rol", async () => {
    vi.mocked(getManagedUsers).mockResolvedValue(
      response([{ ...user, roles: [...user.roles, { id: "r2", code: "administrador", name: "Administrador", career_name: null }] }]),
    )
    renderWithProviders(<AdminUsersPage />)
    await flush()

    const row = cells()
    expect([...row[0]!.querySelectorAll("[data-user-roles-label]")].map((label) => label.textContent)).toEqual(["Roles"])
    expect([...row[0]!.querySelectorAll("[data-user-role-line]")].map((line) => line.textContent)).toEqual(["Administrador", "Docente · Software"])
    expect(row[2]!.dataset.cardHide).toBe("true")
    expect(row[3]!.dataset.cardHide).toBe("true")
  })

  const assignments = (...items: Array<[ManagedUser["roles"][number]["code"], string | null]>): ManagedUser["roles"] => {
    const names = { administrador: "Administrador", coordinador: "Coordinador", docente: "Docente", bibliotecario: "Bibliotecario" }
    return items.map(([code, career_name], index) => ({ id: `r${index}`, code, name: names[code], career_name }))
  }

  const renderRoles = async (roles: ManagedUser["roles"]) => {
    vi.mocked(getManagedUsers).mockResolvedValue(response([{ ...user, roles }]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    const row = cells()
    const roleItems = [...row[2]!.querySelectorAll("li")]
    return {
      roles: roleItems.map((item) => [...item.querySelectorAll("span")].map((name) => name.textContent)),
      spans: roleItems.map((item) => item.style.gridRow),
      careers: [...row[3]!.querySelectorAll("li")].map((item) => item.textContent),
      mobile: [...row[0]!.querySelectorAll("[data-user-role-line]")].map((line) => line.textContent),
      text: row.map((cell) => cell.textContent),
    }
  }

  it("cada rol aparece una sola vez con todas sus carreras en orden", async () => {
    const table = await renderRoles(assignments(["docente", "Software · SW-10"], ["docente", "Software · SW-9"], ["docente", "Software · SW-8"]))

    expect(table.roles).toEqual([["Docente"]])
    expect(table.spans).toEqual(["span 3"])
    expect(table.careers).toEqual(["Software · SW-8", "Software · SW-9", "Software · SW-10"])
  })

  it("los roles con exactamente las mismas carreras comparten el bloque, también en móvil", async () => {
    const table = await renderRoles(
      assignments(["docente", "Software · SW-9"], ["docente", "Software · SW-8"], ["coordinador", "Software · SW-9"], ["coordinador", "Software · SW-8"]),
    )

    expect(table.roles).toEqual([["Coordinador", "Docente"]])
    expect(table.spans).toEqual(["span 2"])
    expect(table.careers).toEqual(["Software · SW-8", "Software · SW-9"])
    expect(table.mobile).toEqual(["Coordinador, Docente · Software · SW-8, Software · SW-9"])
  })

  it("los roles cuyas carreras no coinciden del todo quedan en bloques separados", async () => {
    const table = await renderRoles(assignments(["docente", "Software · SW-8"], ["docente", "Software · SW-9"], ["coordinador", "Software · SW-9"]))

    expect(table.roles).toEqual([["Coordinador"], ["Docente"]])
    expect(table.spans).toEqual(["span 1", "span 2"])
    expect(table.careers).toEqual(["Software · SW-9", "Software · SW-8", "Software · SW-9"])
    expect(table.mobile).toEqual(["Coordinador · Software · SW-9", "Docente · Software · SW-8, Software · SW-9"])
  })

  it("Administrador dice «Todas las carreras», como Biblioteca, y comparte su fila con ese rol", async () => {
    const table = await renderRoles(assignments(["bibliotecario", null], ["administrador", null]))

    expect(table.roles).toEqual([["Administrador", "Bibliotecario"]])
    expect(table.careers).toEqual(["Todas las carreras"])
    expect(table.mobile).toEqual(["Administrador, Bibliotecario"])
  })

  it("una cuenta sin rol vigente se sigue mostrando igual", async () => {
    const table = await renderRoles([])

    expect(table.text[0]).toContain("Sin rol vigente")
    expect(table.text.slice(2, 4)).toEqual(["—", "—"])
  })

  it("lee los filtros de la dirección y «Quitar filtros» vuelve a cargar sin ellos", async () => {
    navigation.reset("/admin/usuarios?q=ana&status=active&page=2")
    vi.mocked(getManagedUsers).mockResolvedValue(response([user]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    expect(getManagedUsers).toHaveBeenCalledWith({ q: "ana", status: "active", role: "all", career: "all", page: 2 })
    expect(document.body.querySelector<HTMLInputElement>("#users-search")!.value).toBe("ana")

    fireEvent.click([...document.body.querySelectorAll("button")].find((button) => button.textContent === "Quitar filtros")!)
    await flush()

    expect(getManagedUsers).toHaveBeenLastCalledWith({ q: "", status: "all", role: "all", career: "all", page: 1 })
    expect(navigation.fullPath).toBe("/admin/usuarios")
  })

  it("ordena todas las cuentas desde el encabezado: vuelve a la página 1, no lo pone en la dirección y lo anuncia", async () => {
    navigation.reset("/admin/usuarios?page=3")
    vi.mocked(getManagedUsers).mockResolvedValue(response([user]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    const button = screen.getByRole("button", { name: "Usuario" })
    expect(button.closest("th")!.hasAttribute("aria-sort")).toBe(false)
    fireEvent.click(button)
    await flush()

    expect(getManagedUsers).toHaveBeenLastCalledWith({ q: "", status: "all", role: "all", career: "all", sort: "name", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Usuario" }).getAttribute("aria-sort")).toBe("ascending")
    expect(navigation.fullPath).toBe("/admin/usuarios")
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Usuario, ascendente, 1 fila")

    fireEvent.click(screen.getByRole("button", { name: "Usuario" }))
    await flush()
    expect(getManagedUsers).toHaveBeenLastCalledWith({ q: "", status: "all", role: "all", career: "all", sort: "name", dir: "desc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Usuario" }).getAttribute("aria-sort")).toBe("descending")
  })

  it.each([["Roles", "role"], ["Carrera", "career"]])("ordena también por «%s» desde el encabezado", async (label, column) => {
    vi.mocked(getManagedUsers).mockResolvedValue(response([user]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    fireEvent.click(screen.getByRole("button", { name: label }))
    await flush()

    expect(getManagedUsers).toHaveBeenLastCalledWith({ q: "", status: "all", role: "all", career: "all", sort: column, dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: label }).getAttribute("aria-sort")).toBe("ascending")
    expect(navigation.fullPath).toBe("/admin/usuarios")
  })

  it("el selector «Ordenar por» conserva los filtros y pide la lista una sola vez", async () => {
    navigation.reset("/admin/usuarios?q=ana&page=2")
    vi.mocked(getManagedUsers).mockResolvedValue(response([user]))
    renderWithProviders(<AdminUsersPage />)
    await flush()

    expect(getManagedUsers).toHaveBeenCalledWith({ q: "ana", status: "all", role: "all", career: "all", page: 2 })
    vi.mocked(getManagedUsers).mockClear()

    const actor = userEvent.setup()
    await actor.click(screen.getByRole("combobox", { name: "Ordenar por" }))
    await actor.click(await screen.findByRole("option", { name: "Usuario: Z a A" }))
    await flush()

    expect(getManagedUsers).toHaveBeenCalledTimes(1)
    expect(getManagedUsers).toHaveBeenCalledWith({ q: "ana", status: "all", role: "all", career: "all", sort: "name", dir: "desc", page: 1 })
    expect(navigation.fullPath).toBe("/admin/usuarios?q=ana")
  })
})
