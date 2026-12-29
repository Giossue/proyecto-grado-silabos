import { act, fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState, type ComponentProps } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { CatalogEditDialog } from "@/components/domain/academic/CatalogEditDialog"
import { CatalogRecordDialog } from "@/components/domain/academic/CatalogRecordDialog"
import { buttonWithText, keepClosingDialogs } from "@/components/domain/academic/academicTestUtils"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush, renderWithProviders } from "@/test/render"

// jsdom cannot decode images
vi.mock("@/lib/logoPrepare", () => ({
  loadLogo: vi.fn().mockResolvedValue({ image: {}, transparent: true }),
  prepareLogo: vi.fn().mockResolvedValue(new File(["png"], "logo.png", { type: "image/png" })),
  prepareLogoFile: vi.fn().mockResolvedValue(new File(["png"], "logo.png", { type: "image/png" })),
}))
vi.mock("@/api/academic", async (importOriginal) => ({ ...(await importOriginal<object>()), createAcademicRecord: vi.fn() }))

const pickers = vi.hoisted(() => ({ props: {} as Record<string, { value?: string; minValue?: string; onValueChange?: (value: string) => void }> }))
vi.mock("@/components/DatePicker", () => ({
  DatePicker: (props: { id: string; value?: string; minValue?: string; ariaInvalid?: boolean; onValueChange?: (value: string) => void }) => {
    pickers.props[props.id] = props
    return <input readOnly id={props.id} aria-invalid={props.ariaInvalid} />
  },
}))

type RecordOptions = ComponentProps<typeof CatalogRecordDialog>["options"]

const options = {
  faculties: [{ id: "01a1c5ba-2222-7000-8000-999999999999", nombre: "Ciencias" }],
  careers: [],
  periods: [],
  shiftOptions: [],
  currentCurricula: [],
  activeSubjects: [],
  scheduledSubjects: [],
  parallels: [],
  teacherUsers: [],
} as unknown as RecordOptions

const editBase = {
  faculties: [],
  showTrigger: false,
  open: true,
}

const localToday = (): string => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function Harness({ entity, onSaved }: { entity: "facultad" | "carrera" | "periodo"; onSaved?: (message: string) => void }) {
  const [open, setOpen] = useState(true)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir de nuevo
      </button>
      <CatalogRecordDialog entity={entity} options={options} showTrigger={false} open={open} onOpenChange={setOpen} onSaved={onSaved} />
    </>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("academic catalog code fields", () => {
  it("omits faculty code and requires career code on creation", async () => {
    const faculty = renderWithProviders(<Harness entity="facultad" />)
    await flush()

    expect(document.body.querySelector("#catalog-code")).toBeNull()
    expect(document.body.textContent).not.toContain("Código de facultad")
    faculty.unmount()

    renderWithProviders(<Harness entity="carrera" />)
    await flush()

    const careerCode = document.body.querySelector<HTMLInputElement>("#catalog-code")
    expect(careerCode?.getAttribute("aria-required")).toBe("true")
    expect(careerCode?.required).toBe(false)
    expect(document.body.textContent).toContain("Código de carrera")
    expect(document.body.textContent).not.toContain("Código de malla curricular")
  })

  it("orders faculty name and logo fields, without a campus field", async () => {
    renderWithProviders(<Harness entity="facultad" />)
    await flush()

    const nameLabel = document.body.querySelector('label[for="catalog-name"]')
    const logoLabel = document.body.querySelector('label[for="faculty-logo"]')
    expect(nameLabel?.textContent).toContain("Nombre de facultad")
    expect(document.body.querySelector("#catalog-campus")).toBeNull()
    expect(document.body.textContent).not.toMatch(/campus/i)
    expect(logoLabel).not.toBeNull()
    const dropzone = document.body.querySelector("[data-file-dropzone]")!
    const hint = document.getElementById(dropzone.getAttribute("aria-describedby")!)!
    expect(dropzone.contains(hint)).toBe(true)
    expect(hint.textContent).toBe("PNG, JPG o WebP")
    expect(document.body.textContent).not.toContain("fondo sólido")
    expect(document.body.textContent).not.toContain("Opcional para Administración")
    expect(nameLabel!.compareDocumentPosition(logoLabel!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("does not ask for a period code or teaching weeks", async () => {
    renderWithProviders(<Harness entity="periodo" />)
    await flush()

    expect(document.body.querySelector("#catalog-code")).toBeNull()
    expect(document.body.querySelector("input#catalog-teaching-weeks")).toBeNull()
    expect(document.body.textContent).not.toContain("Código del periodo")
    expect(document.body.textContent).not.toContain("Semanas lectivas calculadas")
  })

  it("allows a period that already started and keeps its end after its start", async () => {
    renderWithProviders(<Harness entity="periodo" />)
    await flush()

    expect(pickers.props["catalog-starts-on"]!.minValue).toBeUndefined()
    expect(pickers.props["catalog-ends-on"]!.minValue).toBe(localToday())

    act(() => pickers.props["catalog-ends-on"]!.onValueChange!("2029-12-18"))
    act(() => pickers.props["catalog-starts-on"]!.onValueChange!("2030-01-10"))
    await flush()

    expect(pickers.props["catalog-ends-on"]!.minValue).toBe("2030-01-10")
    expect(pickers.props["catalog-ends-on"]!.value).toBe("")
  })

  it("omits faculty code on edit", async () => {
    renderWithProviders(<CatalogEditDialog entity="facultad" recordId="faculty-1" recordName="Facultad de prueba" {...editBase} />)
    await flush()

    expect(document.body.querySelector("#edit-code-faculty-1")).toBeNull()
    expect(document.body.textContent).not.toContain("Código de facultad")
  })

  it("does not require a faculty logo when none is configured and shows the current one", async () => {
    const withoutLogo = renderWithProviders(
      <CatalogEditDialog entity="facultad" recordId="faculty-without-logo" recordName="Facultad sin logo" logoUrl={null} {...editBase} />,
    )
    await flush()

    expect(document.body.querySelector('img[alt="Logo actual de la facultad"]')).toBeNull()
    expect(document.body.querySelector<HTMLInputElement>("#edit-faculty-logo-faculty-without-logo")?.required).toBe(false)
    withoutLogo.unmount()

    renderWithProviders(
      <CatalogEditDialog entity="facultad" recordId="faculty-with-logo" recordName="Facultad con logo" logoUrl="/logos/facultad/faculty-with-logo?v=1" {...editBase} />,
    )
    await flush()

    expect(document.body.querySelector<HTMLImageElement>('img[alt="Logo actual de la facultad"]')?.src).toContain("/logos/facultad/faculty-with-logo?v=1")
    expect(document.body.querySelector("#edit-faculty-logo-faculty-with-logo")).toBeNull()
  })

  it("does not ask for a period code on edit", async () => {
    renderWithProviders(
      <CatalogEditDialog entity="periodo" recordId="period-1" recordName="Agosto-Diciembre 2026" startsOn="2026-08-17" endsOn="2026-12-18" {...editBase} />,
    )
    await flush()

    expect(document.body.querySelector("#edit-code-period-1")).toBeNull()
    expect(document.body.querySelector("input#edit-teaching-weeks-period-1")).toBeNull()
    expect(document.body.textContent).not.toContain("Semanas lectivas calculadas")
  })
})

const chooseNative = (index: number, value: string): void => {
  fireEvent.change(document.body.querySelectorAll<HTMLSelectElement>("form select")[index]!, { target: { value } })
}

const fillCareer = async (): Promise<void> => {
  fireEvent.change(document.body.querySelector("#catalog-career-name")!, { target: { value: "Software" } })
  fireEvent.change(document.body.querySelector("#catalog-code")!, { target: { value: "SW" } })
    chooseNative(0, "01a1c5ba-2222-7000-8000-999999999999")
  await flush()
}

describe("salida del formulario de creación", () => {
  it("al crear, el formulario se cierra con lo escrito y se limpia al volver a abrirlo", async () => {
    keepClosingDialogs()
    vi.mocked(createAcademicRecord).mockResolvedValue({ message: "Carrera creada." } as never)
    const onSaved = vi.fn()
    renderWithProviders(<Harness entity="carrera" onSaved={onSaved} />)
    await flush()
    const name = (): HTMLInputElement => document.body.querySelector<HTMLInputElement>("#catalog-career-name")!
    await fillCareer()
    fireEvent.submit(name().closest("form")!)
    await flush()

    expect(createAcademicRecord).toHaveBeenCalledWith("carrera", expect.any(FormData))
    expect(onSaved.mock.calls).toEqual([["Carrera creada."]])
    expect(document.body.querySelector('[role="dialog"]')?.getAttribute("data-state")).toBe("closed")
    expect(name().value).toBe("Software")

    fireEvent.click(screen.getByText("Abrir de nuevo"))
    await flush()
    expect(name().value).toBe("")
  })
})

describe("botón de crear y errores de campo", () => {
  it("«Crear carrera» está siempre encendido: sin facultad la marca, lleva el foco allí y al elegirla se quita el error", async () => {
    vi.mocked(createAcademicRecord).mockReset()
    const actor = userEvent.setup()
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    fireEvent.change(document.body.querySelector("#catalog-career-name")!, { target: { value: "Software" } })
    fireEvent.change(document.body.querySelector("#catalog-code")!, { target: { value: "SW" } })
    await flush()

    expect(buttonWithText("Crear carrera")!.disabled).toBe(false)
    fireEvent.click(buttonWithText("Crear carrera")!)
    await flush()
    const faculty = screen.getByRole("combobox", { name: /Facultad/ })
    expect(createAcademicRecord).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("El campo facultad es obligatorio")
    expect(document.activeElement).toBe(faculty)

    await actor.click(faculty)
    await actor.click(await screen.findByRole("option", { name: "Ciencias" }))
    await flush()
    expect(document.body.textContent).not.toContain("El campo facultad es obligatorio")
    expect(screen.queryByRole("combobox", { name: /Modalidad/ })).toBeNull()
  })

  it("el periodo sin fechas marca las dos y lleva el foco a la primera, cada vez que se pulsa", async () => {
    vi.mocked(createAcademicRecord).mockReset()
    renderWithProviders(<Harness entity="periodo" />)
    await flush()

    for (let turn = 0; turn < 2; turn += 1) {
      const create = buttonWithText("Crear periodo")!
      expect(create.disabled).toBe(false)
      create.focus()
      fireEvent.click(create)
      await flush()
      expect(document.body.textContent).toContain("El campo fecha de inicio es obligatorio")
      expect(document.body.textContent).toContain("El campo fecha de fin es obligatorio")
      expect(document.activeElement?.id).toBe("catalog-starts-on")
    }
    expect(createAcademicRecord).not.toHaveBeenCalled()
  })

  it("un periodo que se cruza con otro muestra el mensaje en la fecha de inicio", async () => {
    vi.mocked(createAcademicRecord).mockReset().mockRejectedValue(new ApiError("Datos no válidos", 422, { starts_on: ["Las fechas se cruzan con el periodo ABRIL-AGOSTO 2027 (5 abr 2027 – 20 ago 2027)."] }))
    renderWithProviders(<Harness entity="periodo" />)
    await flush()
    act(() => pickers.props["catalog-starts-on"]!.onValueChange!("2027-08-01"))
    act(() => pickers.props["catalog-ends-on"]!.onValueChange!("2027-12-18"))
    fireEvent.click(buttonWithText("Crear periodo")!)
    await flush()

    expect(document.querySelector('[data-slot="field-error"]')!.textContent).toBe("Las fechas se cruzan con el periodo ABRIL-AGOSTO 2027 (5 abr 2027 – 20 ago 2027)")
    expect(document.activeElement?.id).toBe("catalog-starts-on")
  })

  it("el botón solo se apaga mientras se envía", async () => {
    vi.mocked(createAcademicRecord).mockReset().mockReturnValue(new Promise(() => undefined))
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    await fillCareer()
    fireEvent.click(buttonWithText("Crear carrera")!)
    await flush()

    expect(buttonWithText("Crear carrera")!.disabled).toBe(true)
  })

  it("la carrera nueva no pide ciclos ni los envía: la malla se crea después", async () => {
    vi.mocked(createAcademicRecord).mockReset().mockResolvedValue({ message: "Carrera creada." } as never)
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    expect(document.body.querySelector("#catalog-cycle-count")).toBeNull()
    expect(document.body.textContent).not.toContain("ciclos")
    await fillCareer()
    fireEvent.submit(document.body.querySelector("form")!)
    await flush()

    const [, payload] = vi.mocked(createAcademicRecord).mock.calls[0]!
    expect([...(payload as FormData).keys()]).not.toContain("cycle_count")
  })

  it("los campos de la carrera dicen a qué se refieren", async () => {
    renderWithProviders(<Harness entity="carrera" />)
    await flush()

    const label = (id: string): string => document.body.querySelector(`label[for="${id}"]`)?.textContent ?? ""
    expect(label("catalog-faculty")).toContain("Facultad asociada")
    expect(label("catalog-career-name")).toContain("Nombre de carrera")
  })

  it("el error del servidor de un campo se quita al cambiar ese campo", async () => {
    vi.mocked(createAcademicRecord).mockRejectedValue(new ApiError("Datos no válidos", 422, { code: ["Ya existe una carrera con ese código."], nombre: ["Revise el nombre."] }))
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    await fillCareer()
    fireEvent.submit(document.body.querySelector("form")!)
    await flush()
    expect(document.body.textContent).toContain("Ya existe una carrera con ese código")

    fireEvent.change(document.body.querySelector<HTMLInputElement>("#catalog-code")!, { target: { value: "SW-2" } })
    await flush()

    expect(document.body.textContent).not.toContain("Ya existe una carrera con ese código")
    expect(document.body.textContent).toContain("Revise el nombre")
  })
})

describe("fallos al crear", () => {
  it.each(formFailures("No se pudo crear la carrera. Inténtelo de nuevo"))("si %s, la ventana lo dice y conserva lo escrito", async (_, reason, message) => {
    vi.mocked(createAcademicRecord).mockReset().mockRejectedValue(reason)
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    await fillCareer()
    fireEvent.submit(document.body.querySelector("form")!)
    await flush()

    expect(shownFailure()).toBe(message)
    expect(document.body.querySelector<HTMLInputElement>("#catalog-career-name")!.value).toBe("Software")
  })
})

describe("facultad nueva desde la carrera", () => {
  const NEW_ID = "01a1c5ba-2222-7000-8000-000000000009"

  it("se registra desde el desplegable y queda seleccionada sin perder lo escrito de la carrera", async () => {
    URL.createObjectURL = vi.fn(() => "blob:logo")
    URL.revokeObjectURL = vi.fn()
    vi.mocked(createAcademicRecord).mockReset().mockResolvedValue({ message: "Registro institucional creado.", id: NEW_ID })
    const actor = userEvent.setup()
    renderWithProviders(<Harness entity="carrera" />)
    await flush()
    fireEvent.change(document.body.querySelector("#catalog-career-name")!, { target: { value: "Software" } })

    await actor.click(screen.getByRole("combobox", { name: /Facultad/ }))
    await actor.click(screen.getByRole("option", { name: "Registrar nueva facultad" }))
    await flush()
    const faculty = screen.getByRole("dialog", { name: "Nueva facultad" })
    expect(document.body.querySelectorAll("#catalog-name")).toHaveLength(1)
    fireEvent.change(faculty.querySelector("#catalog-name")!, { target: { value: "Salud" } })
    fireEvent.change(faculty.querySelector("#faculty-logo")!, { target: { files: [new File(["x"], "logo.png", { type: "image/png" })] } })
    await flush()
    fireEvent.submit(faculty.querySelector("form")!)
    await flush()

    expect(vi.mocked(createAcademicRecord).mock.calls.map(([entity]) => entity)).toEqual(["facultad"])
    expect(screen.queryByRole("dialog", { name: "Nueva facultad" })).toBeNull()
    expect(document.body.querySelector<HTMLInputElement>("#catalog-career-name")!.value).toBe("Software")
    expect(screen.getByRole("combobox", { name: /Facultad/ }).textContent).toContain("Salud")

    fireEvent.change(document.body.querySelector("#catalog-code")!, { target: { value: "SW" } })
          await flush()
    fireEvent.submit(document.body.querySelector("#catalog-career-name")!.closest("form")!)
    await flush()

    const [entity, payload] = vi.mocked(createAcademicRecord).mock.calls[1]!
    expect(entity).toBe("carrera")
    expect((payload as FormData).get("faculty_id")).toBe(NEW_ID)
  })
})
