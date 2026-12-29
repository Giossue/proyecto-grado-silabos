import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ManagedUserDialog } from "@/components/domain/identity/ManagedUserDialog"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush, renderWithProviders } from "@/test/render"

const { createCareerTeacher, createManagedUser } = vi.hoisted(() => ({ createCareerTeacher: vi.fn(), createManagedUser: vi.fn() }))
vi.mock("@/api/career-academics", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/career-academics")>()), createCareerTeacher }))

vi.mock("@/api/admin-users", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin-users")>()), createManagedUser }))

const teacherCareer = { id: "career-1", name: "Software" }

describe("ManagedUserDialog", () => {
  it("no solicita ni muestra una contraseña al crear la cuenta", async () => {
    renderWithProviders(<ManagedUserDialog open teacherCareer={teacherCareer} />)
    await flush()

    expect(document.querySelector("#managed-user-password")).toBeNull()
  })

  it("pide nombres y apellidos del docente, los dos obligatorios", async () => {
    renderWithProviders(<ManagedUserDialog open teacherCareer={teacherCareer} />)
    await flush()

    for (const part of ["nombres", "apellidos"]) {
      expect(document.querySelector(`#managed-user-${part}`)?.getAttribute("aria-required")).toBe("true")
    }
    expect(document.querySelector("#managed-user-name")).toBeNull()
  })

  it("también pide nombres y apellidos en el alta de cuentas de Administración", async () => {
    renderWithProviders(<ManagedUserDialog open />)
    await flush()

    for (const part of ["nombres", "apellidos"]) {
      expect(document.querySelector(`#managed-user-${part}`)?.getAttribute("aria-required")).toBe("true")
    }
    expect(document.querySelector("#managed-user-name")).toBeNull()
  })

  it("en Administración el rol inicial propuesto es Coordinador", async () => {
    const roles = [
      { codigo: "coordinador", nombre: "Coordinador" },
      { codigo: "docente", nombre: "Docente" },
      { codigo: "bibliotecario", nombre: "Bibliotecario" },
    ]
    renderWithProviders(<ManagedUserDialog open roles={roles} careers={[]} />)
    await flush()

    expect(document.querySelector("#managed-user-role")?.textContent).toContain("Coordinador")
    expect(document.querySelector("#managed-user-career")).not.toBeNull()
  })

  it("revisa nombres y apellidos antes de enviar y manda los dos campos tal como se escribieron", async () => {
    createCareerTeacher.mockResolvedValue({ message: "Docente creado" })
    renderWithProviders(<ManagedUserDialog open teacherCareer={teacherCareer} />)
    await flush()
    const type = async (id: string, value: string) => {
      fireEvent.change(document.querySelector<HTMLInputElement>(`#managed-user-${id}`)!, { target: { value } })
      await flush()
    }
    const submit = async () => {
      fireEvent.submit(document.querySelector<HTMLFormElement>('[role="dialog"] form')!)
      await flush()
    }

    await type("nombres", "ana 2")
    await type("email", "ana@ueb.edu.ec")
    await type("cedula", "0102030400")
    await submit()
    expect(createCareerTeacher).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Los nombres solo admiten letras, espacios, apóstrofo y guion")
    expect(document.body.textContent).toContain("Los apellidos son obligatorios")

    await type("nombres", "María  José")
    await type("apellidos", "De la Cruz-O'Neil")
    await submit()
    expect(createCareerTeacher).toHaveBeenCalledWith({ nombres: "María José", apellidos: "De la Cruz-O'Neil", correo_electronico: "ana@ueb.edu.ec", cedula: "0102030400" })
  })

  it("la cédula es obligatoria, se revisa antes de enviar y se manda sin espacios", async () => {
    createCareerTeacher.mockClear()
    renderWithProviders(<ManagedUserDialog open teacherCareer={teacherCareer} />)
    await flush()
    const type = async (id: string, value: string) => {
      fireEvent.change(document.querySelector<HTMLInputElement>(`#managed-user-${id}`)!, { target: { value } })
      await flush()
    }
    const submit = async () => {
      fireEvent.submit(document.querySelector<HTMLFormElement>('[role="dialog"] form')!)
      await flush()
    }

    expect(document.querySelector("#managed-user-cedula")?.getAttribute("aria-required")).toBe("true")
    await type("nombres", "Ana")
    await type("apellidos", "Pérez")
    await type("email", "ana@ueb.edu.ec")
    await submit()
    expect(createCareerTeacher).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("El campo cédula es obligatorio")

    await type("cedula", "0102030406")
    await submit()
    expect(createCareerTeacher).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("La cédula no es válida: escriba los 10 dígitos")

    await type("cedula", " 0102030400 ")
    await submit()
    expect(createCareerTeacher).toHaveBeenCalledWith({ nombres: "Ana", apellidos: "Pérez", correo_electronico: "ana@ueb.edu.ec", cedula: "0102030400" })
  })

  const fillPerson = async (): Promise<void> => {
    for (const [id, value] of [["nombres", "Ana"], ["apellidos", "Pérez"], ["email", "ana@ueb.edu.ec"], ["cedula", "0102030400"]]) fireEvent.change(document.querySelector<HTMLInputElement>(`#managed-user-${id}`)!, { target: { value } })
    await flush()
    fireEvent.submit(document.querySelector<HTMLFormElement>('[role="dialog"] form')!)
    await flush()
  }

  it.each(formFailures("No se pudo crear el docente. Inténtelo de nuevo"))("al crear un docente, si %s, la ventana lo dice y conserva lo escrito", async (_, reason, message) => {
    createCareerTeacher.mockReset().mockRejectedValue(reason)
    renderWithProviders(<ManagedUserDialog open teacherCareer={teacherCareer} />)
    await flush()
    await fillPerson()

    expect(createCareerTeacher).toHaveBeenCalledTimes(1)
    expect(shownFailure()).toBe(message)
    expect(document.querySelector<HTMLInputElement>("#managed-user-nombres")!.value).toBe("Ana")
  })

  it.each(formFailures("No se pudo crear la cuenta. Inténtelo de nuevo"))("al crear una cuenta, si %s, la ventana lo dice", async (_, reason, message) => {
    createManagedUser.mockReset().mockRejectedValue(reason)
    renderWithProviders(<ManagedUserDialog open roles={[{ codigo: "bibliotecario", nombre: "Bibliotecario" }]} />)
    await flush()
    await userEvent.setup().click(document.querySelector("#managed-user-role")!)
    await userEvent.setup().click(await screen.findByRole("option", { name: "Bibliotecario" }))
    await fillPerson()

    expect(createManagedUser).toHaveBeenCalledTimes(1)
    expect(shownFailure()).toBe(message)
  })
})
