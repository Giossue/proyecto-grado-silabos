import { fireEvent, render } from "@testing-library/react"
import type { ComponentProps } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import type { DatePicker as RealDatePicker } from "@/components/DatePicker"
import { ConvocationPeriodDialog } from "@/components/domain/syllabus/ConvocationPeriodDialog"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush } from "@/test/render"

type PickerProps = ComponentProps<typeof RealDatePicker>

const api = vi.hoisted(() => ({ createAcademicRecord: vi.fn(), createProcess: vi.fn() }))
vi.mock("@/api/academic", async (importOriginal) => ({ ...(await importOriginal<object>()), createAcademicRecord: api.createAcademicRecord }))
vi.mock("@/api/processes", async (importOriginal) => ({ ...(await importOriginal<object>()), createProcess: api.createProcess }))

vi.mock("@/components/DatePicker", () => ({
  DatePicker: (props: PickerProps) => (
    <input data-date-picker data-min={props.minValue ?? ""} data-max={props.maxValue ?? ""} id={props.id} value={props.value ?? ""} aria-required={props.required ? "true" : undefined} aria-invalid={props.ariaInvalid} onChange={(event) => props.onValueChange?.(event.target.value)} />
  ),
}))

afterEach(() => {
  document.body.innerHTML = ""
  vi.clearAllMocks()
})

const pickers = (): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>("[data-date-picker]")]
const choose = (picker: HTMLInputElement, value: string): void => {
  fireEvent.change(picker, { target: { value } })
}
const submitForm = async (): Promise<void> => {
  fireEvent.submit(document.querySelector("form")!)
  await flush()
}
const fillSteps = async (): Promise<void> => {
  const [starts, ends] = pickers()
  choose(starts!, "2026-10-05")
  choose(ends!, "2027-02-26")
  await flush()
  await submitForm()
  const [opens, due] = pickers()
  choose(opens!, "2026-10-06")
  choose(due!, "2026-10-30")
  await flush()
}
const mountDialog = async () => {
  const onSaved = vi.fn()
  const view = render(<ConvocationPeriodDialog open onOpenChange={vi.fn()} onSaved={onSaved} />)
  await flush()

  return { ...view, onSaved }
}

const heading = (): [string, string] => {
  const dialog = document.querySelector('[role="dialog"]')!
  return [dialog.querySelector('[data-slot="dialog-title"]')!.textContent!, dialog.querySelector('[data-slot="dialog-description"]')!.textContent!]
}
const PERIOD_STEP: [string, string] = ["Periodo académico", "Defina el inicio y el fin de clases"]
const DRAFTING_STEP: [string, string] = ["Elaboración de sílabos", "Defina el inicio de la elaboración y la fecha límite de entrega, dentro del periodo"]

describe("ConvocationPeriodDialog", () => {
  it("«Fin de clases» no admite días anteriores a hoy ni al inicio, aunque las clases ya hayan empezado", async () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date())
    const { unmount } = await mountDialog()
    const [starts, ends] = pickers()
    expect(ends!.dataset.min).toBe(today)

    choose(starts!, "2020-03-02")
    await flush()
    expect(pickers()[1]!.dataset.min).toBe(today)

    choose(starts!, "2099-03-02")
    await flush()
    expect(pickers()[1]!.dataset.min).toBe("2099-03-02")
    expect(pickers()[0]!.dataset.min).toBe("")
    unmount()
  })

  it("la elaboración va dentro del periodo: el calendario no deja días de antes ni de después, y al cambiarlo se borran las que quedan fuera", async () => {
    const { unmount } = await mountDialog()
    choose(pickers()[0]!, "2099-03-09")
    choose(pickers()[1]!, "2099-07-10")
    await flush()
    await submitForm()
    expect(pickers().map((picker) => [picker.dataset.min, picker.dataset.max])).toEqual([["2099-03-09", "2099-07-10"], ["2099-03-09", "2099-07-10"]])
    choose(pickers()[0]!, "2099-03-16")
    choose(pickers()[1]!, "2099-04-03")
    await flush()
    expect(pickers()[1]!.dataset.min).toBe("2099-03-16")

    fireEvent.click([...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Atrás")!)
    await flush()
    choose(pickers()[0]!, "2099-03-23")
    await flush()
    await submitForm()
    expect(pickers().map((picker) => picker.value)).toEqual(["", "2099-04-03"])
    unmount()
  })

  it("el título y la descripción del modal cambian con el paso, sin repetirlos dentro del formulario", async () => {
    const { unmount } = await mountDialog()
    expect(heading()).toEqual(PERIOD_STEP)
    expect(document.querySelector("form")!.textContent).not.toContain("Periodo académico")
    expect(document.querySelector("form")!.textContent).not.toContain("la etiqueta se genera")

    const [starts, ends] = pickers()
    choose(starts!, "2026-10-05")
    choose(ends!, "2027-02-26")
    await flush()
    await submitForm()
    expect(heading()).toEqual(DRAFTING_STEP)
    expect(document.querySelector("form")!.textContent).not.toContain("Elaboración de sílabos")
    expect(document.querySelector("form")!.textContent).not.toContain("Elija cuándo")
    unmount()
  })

  it("un periodo largo no muestra semanas ni se bloquea", async () => {
    const { unmount } = await mountDialog()
    const [starts, ends] = pickers()
    const next = (): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Siguiente"))!
    choose(starts!, "2026-10-05")
    choose(ends!, "2027-10-04")
    await flush()
    expect(document.body.textContent).not.toMatch(/semanas?/i)
    expect(next().disabled).toBe(false)
    await submitForm()
    expect(document.body.textContent).toContain("Elaboración de sílabos")
    unmount()
  })

  it("pide el periodo primero, no avanza sin fechas y luego pide la elaboración", async () => {
    const { unmount } = await mountDialog()
    let current = pickers()
    expect(current).toHaveLength(2)
    expect(current.every((picker) => picker.getAttribute("aria-required") === "true")).toBe(true)
    expect(current.every((picker) => picker.value === "")).toBe(true)
    await submitForm()
    expect(pickers()).toHaveLength(2)
    expect(document.body.textContent).toContain("Periodo académico")

    choose(current[0]!, "2026-10-05")
    choose(current[1]!, "2027-02-26")
    await flush()
    await submitForm()
    current = pickers()
    expect(current).toHaveLength(2)
    expect(document.body.textContent).toContain("Elaboración de sílabos")
    expect(current.every((picker) => picker.value === "")).toBe(true)
    unmount()
  })

  const buttonNamed = (name: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === name)!
  const press = async (name: string): Promise<void> => {
    fireEvent.click(buttonNamed(name))
    await flush()
  }

  it("«Siguiente» está siempre encendido: marca las fechas que faltan, con el foco en la primera, y el error se quita al elegirla", async () => {
    const { unmount } = await mountDialog()
    expect(buttonNamed("Siguiente").disabled).toBe(false)
    await press("Siguiente")

    expect(heading()).toEqual(PERIOD_STEP)
    expect(document.body.textContent).toContain("El campo fecha de inicio es obligatorio")
    expect(document.body.textContent).toContain("El campo fecha de fin es obligatorio")
    expect(document.activeElement).toBe(pickers()[0])

    choose(pickers()[0]!, "2026-10-05")
    await flush()
    expect(document.body.textContent).not.toContain("El campo fecha de inicio es obligatorio")
    await press("Siguiente")
    expect(document.activeElement).toBe(pickers()[1])
    unmount()
  })

  it("«Abrir proceso de sílabos» está encendido sin fechas: las marca y no envía nada", async () => {
    const { unmount } = await mountDialog()
    choose(pickers()[0]!, "2026-10-05")
    choose(pickers()[1]!, "2027-02-26")
    await flush()
    await press("Siguiente")
    expect(heading()).toEqual(DRAFTING_STEP)
    expect(document.body.textContent).not.toContain("es obligatorio")
    expect(buttonNamed("Abrir proceso de sílabos").disabled).toBe(false)
    await press("Abrir proceso de sílabos")

    expect(document.body.textContent).toContain("El campo fecha de inicio es obligatorio")
    expect(document.body.textContent).toContain("El campo fecha límite es obligatorio")
    expect(document.activeElement).toBe(pickers()[0])
    expect(api.createAcademicRecord).not.toHaveBeenCalled()
    unmount()
  })

  it("el primer paso aparece quieto al abrir y solo se desliza al cambiar de paso", async () => {
    const { unmount } = await mountDialog()
    const step = (): HTMLElement => document.querySelector<HTMLElement>('[data-slot="field-set"]')!
    expect(heading()).toEqual(PERIOD_STEP)
    expect(step().className).not.toMatch(/animate-in|slide-in|convocation-step/)

    const [starts, ends] = pickers()
    choose(starts!, "2026-10-05")
    choose(ends!, "2027-02-26")
    await flush()
    await submitForm()
    expect(heading()).toEqual(DRAFTING_STEP)
    expect(step().className).toContain("animate-in")
    expect(step().className).toContain("slide-in-from-right-8")

    const back = [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Atrás")!
    fireEvent.click(back)
    await flush()
    expect(heading()).toEqual(PERIOD_STEP)
    expect(step().className).toContain("slide-in-from-left-8")
    unmount()
  })

  it("si la apertura falla, el reintento no vuelve a crear el periodo", async () => {
    api.createAcademicRecord.mockResolvedValue({ message: "Registro institucional creado.", id: "p1" })
    api.createProcess.mockRejectedValueOnce(new ApiError("Error", 422, { process: ["Ya hay un periodo académico en curso."] })).mockResolvedValueOnce({ message: "Periodo académico abierto." })
    const { unmount, onSaved } = await mountDialog()
    await fillSteps()
    await submitForm()
    expect(document.body.textContent).toContain("El periodo se creó")
    await submitForm()

    expect(api.createAcademicRecord).toHaveBeenCalledTimes(1)
    expect(api.createProcess).toHaveBeenCalledTimes(2)
    expect(onSaved.mock.calls[0]).toEqual(["Periodo académico abierto."])
    unmount()
  })

  it.each(formFailures("No se pudo abrir el proceso de sílabos. Inténtelo de nuevo"))("si %s, la ventana lo dice y no se cierra", async (_, reason, message) => {
    api.createAcademicRecord.mockResolvedValue({ message: "Registro institucional creado.", id: "p1" })
    api.createProcess.mockRejectedValueOnce(reason)
    const { unmount, onSaved } = await mountDialog()
    await fillSteps()
    await submitForm()

    expect(shownFailure()).toBe(message)
    expect(onSaved).not.toHaveBeenCalled()
    unmount()
  })

  it("si las fechas se cruzan con otro periodo, vuelve al primer paso con el mensaje en la fecha de inicio, y se puede corregir", async () => {
    api.createAcademicRecord
      .mockRejectedValueOnce(new ApiError("Datos no válidos", 422, { starts_on: ["Las fechas se cruzan con el periodo OCTUBRE-MARZO 2026-2027 (1 oct 2026 – 31 mar 2027)."] }))
      .mockResolvedValueOnce({ message: "Registro institucional creado.", id: "p1" })
    api.createProcess.mockResolvedValue({ message: "Periodo académico abierto." })
    const { unmount, onSaved } = await mountDialog()
    await fillSteps()
    await submitForm()

    expect(heading()).toEqual(PERIOD_STEP)
    expect(document.querySelector('[data-slot="field-error"]')!.textContent).toBe("Las fechas se cruzan con el periodo OCTUBRE-MARZO 2026-2027 (1 oct 2026 – 31 mar 2027)")
    expect(document.activeElement).toBe(pickers()[0])
    expect(api.createProcess).not.toHaveBeenCalled()

    choose(pickers()[1]!, "2027-03-05")
    await flush()
    await submitForm()
    expect(heading()).toEqual(DRAFTING_STEP)
    await submitForm()
    expect(onSaved.mock.calls).toEqual([["Periodo académico abierto."]])
    unmount()
  })

  it("crea el periodo y abre el periodo académico con el id devuelto", async () => {
    api.createAcademicRecord.mockResolvedValue({ message: "Registro institucional creado.", id: "p1" })
    api.createProcess.mockResolvedValue({ message: "Periodo académico abierto." })
    const { unmount, onSaved } = await mountDialog()
    await fillSteps()
    await submitForm()

    expect(api.createProcess).toHaveBeenCalledWith({ period_id: "p1", starts_at: "2026-10-06", due_at: "2026-10-30" })
    expect(onSaved.mock.calls[0]).toEqual(["Periodo académico abierto."])
    unmount()
  })

  it("no muestra las semanas entre las fechas ni deja editarlas", async () => {
    api.createAcademicRecord.mockResolvedValue({ message: "Registro institucional creado.", id: "p1" })
    api.createProcess.mockResolvedValue({ message: "Periodo académico abierto." })
    const { unmount } = await mountDialog()
    const [starts, ends] = pickers()
    choose(starts!, "2026-10-05")
    choose(ends!, "2027-02-26")
    await flush()
    expect(document.querySelector("#convocation-period-weeks")).toBeNull()
    expect(document.body.textContent).not.toMatch(/semanas?/i)
    await fillSteps()
    await submitForm()

    expect(api.createAcademicRecord).toHaveBeenLastCalledWith("periodo", { starts_on: "2026-10-05", ends_on: "2027-02-26" })
    unmount()
  })

  it("al enviar el segundo paso abre el periodo directo, sin frase", async () => {
    const { unmount } = await mountDialog()
    await fillSteps()
    expect(document.body.textContent).not.toContain("ya no se pueden editar")
    await submitForm()

    expect(document.querySelector("#convocation-open-confirm")).toBeNull()
    expect(api.createAcademicRecord).toHaveBeenCalledTimes(1)
    expect(api.createProcess).toHaveBeenCalledTimes(1)
    unmount()
  })
})
