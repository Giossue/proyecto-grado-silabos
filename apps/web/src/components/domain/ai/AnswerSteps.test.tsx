import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { AssistantStep } from "@/api/teacherAssistant"
import { AnswerSteps } from "@/components/domain/ai/AnswerSteps"

const step = (tool: string, detail: string[] = [], ok = true): AssistantStep => ({ tool, ok, detail })
const STEPS = [step("leer_campos", ["Objetivos", "Unidades"]), step("leer_malla"), step("buscar_en_internet", ["temas de redes"]), step("leer_pagina", ["Modelo OSI"])]
const items = (): Array<string | null> => screen.queryAllByRole("listitem").map((item) => item.textContent)

describe("lo que el asistente consultó", () => {
  afterEach(() => vi.useRealTimers())

  it("mientras trabaja, la lista está abierta y se ven los segundos que lleva", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-24T15:00:07Z"))
    const { container } = render(<AnswerSteps steps={STEPS} since="2026-12-24T15:00:00Z" />)

    expect(screen.getByRole("status").textContent).toBe("Preparando la respuesta")
    expect(screen.getByRole("button", { expanded: true }).textContent).toBe("Preparando la respuesta7 s")
    expect(items()).toEqual(["Leo lo que escribiste en el sílaboObjetivos · Unidades", "Reviso la malla", "Busco en internet«temas de redes»", "Leo páginas de internetModelo OSI"])
    act(() => vi.advanceTimersByTime(3000))
    expect(container.textContent).toContain("10 s")
  })

  it("antes del primer paso solo dice que prepara la respuesta", () => {
    render(<AnswerSteps steps={[]} since={new Date().toISOString()} />)

    expect(screen.getByText("Preparando la respuesta", { selector: "[data-slot=trace-title]" })).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("con la respuesta lista queda plegada en una línea que dice qué consultó, y se abre al pulsarla", () => {
    const { rerender } = render(<AnswerSteps steps={STEPS} since={new Date().toISOString()} />)
    rerender(<AnswerSteps steps={STEPS} />)

    expect(screen.queryByRole("status")).toBeNull()
    const line = screen.getByRole("button", { name: "Consulto el sílabo, la malla e internet", expanded: false })
    expect(items()).toEqual([])
    fireEvent.click(line)
    expect(items()).toHaveLength(4)
  })

  it("si la persona la pliega mientras trabaja, no se vuelve a abrir con cada paso", () => {
    const since = new Date().toISOString()
    const { rerender } = render(<AnswerSteps steps={STEPS.slice(0, 1)} since={since} />)
    fireEvent.click(screen.getByRole("button"))
    rerender(<AnswerSteps steps={STEPS} since={since} />)

    expect(items()).toEqual([])
  })

  it("nombra una sola vez los documentos, y lo que no pudo consultar solo sale al abrir", () => {
    render(<AnswerSteps steps={[step("ver_fichas", ["Reglamento"]), step("ver_tablas", ["Rúbrica"]), step("leer_documentos", ["Reglamento"]), step("buscar_en_internet", ["redes"], false)]} />)
    fireEvent.click(screen.getByRole("button", { name: "Consulto los documentos de apoyo" }))

    expect(items()).toEqual(["Reviso las fichas de los documentos de apoyoReglamento", "Abro las tablas de los documentos de apoyoRúbrica", "Leo los documentos de apoyoReglamento", "No pude buscar en internet«redes»"])
    expect(screen.getByText("No pude buscar en internet").closest("[data-status]")!.getAttribute("data-status")).toBe("error")
  })

  it("con un solo paso sin detalle no hay nada que abrir: queda como texto", () => {
    render(<AnswerSteps steps={[step("leer_malla")]} />)

    expect(screen.getByText("Consulto la malla")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("si no pudo consultar nada, lo dice", () => {
    render(<AnswerSteps steps={[step("leer_documentos", ["Reglamento"], false)]} />)
    expect(screen.getByRole("button", { name: "No pude consultar los documentos de apoyo" })).toBeTruthy()
  })

  it("sin pasos, o con una herramienta que ya no existe, no muestra nada", () => {
    const { container, rerender } = render(<AnswerSteps steps={[]} />)
    expect(container.innerHTML).toBe("")
    rerender(<AnswerSteps steps={[step("herramienta_retirada")]} />)
    expect(container.innerHTML).toBe("")
  })
})
