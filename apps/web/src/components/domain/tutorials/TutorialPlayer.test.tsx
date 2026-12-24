import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { gsap } from "gsap"
import { afterEach, describe, expect, it, vi } from "vitest"
import { accessibilitySettings } from "@/composables/useAccessibility"
import { renderWithProviders } from "@/test/render"
import { buildTutorial, chapterAt, chapterProgress } from "./buildTutorial"
import { sceneTools } from "./motion"
import { syllabusJourney } from "./syllabus-journey"
import TutorialPlayer from "./TutorialPlayer"

const stage = (): HTMLElement => document.querySelector<HTMLElement>("[data-tutorial-stage]")!
const part = (name: string): HTMLElement => stage().querySelector<HTMLElement>(`[data-part="${name}"]`)!
const chapterButton = (name: string): HTMLElement => screen.getByRole("button", { name })
const currentChapter = (): string | null | undefined => document.querySelector('[aria-current="step"]')?.textContent

describe("reproductor de tutoriales", () => {
  afterEach(() => act(() => accessibilitySettings.reset()))

  it("no empieza solo: muestra el título, la primera etapa y «Reproducir»", () => {
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)

    expect(screen.getByRole("heading", { name: "Recorrido del sílabo" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Reproducir" })).toBeTruthy()
    expect(screen.getByText("El docente completa las secciones del sílabo y lo envía a revisión")).toBeTruthy()
    expect(stage().getAttribute("aria-hidden")).toBe("true")
  })

  it("se reproduce, se pausa y continúa con el mismo botón", async () => {
    const user = userEvent.setup()
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)

    await user.click(screen.getByRole("button", { name: "Reproducir" }))
    await user.click(screen.getByRole("button", { name: "Pausar" }))
    expect(screen.getByRole("button", { name: "Continuar" })).toBeTruthy()
  })

  it("al pulsar una etapa va a ella, la reproduce y cambia la descripción", async () => {
    const user = userEvent.setup()
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)

    await user.click(chapterButton("Verificación de Biblioteca"))
    expect(currentChapter()).toContain("Verificación de Biblioteca")
    expect(screen.getByText("Biblioteca verifica la bibliografía y la firma")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy()
  })

  it("con «Reducir efectos» cada etapa es una imagen fija y completa, sin botón de reproducir", async () => {
    const user = userEvent.setup()
    act(() => accessibilitySettings.update({ reduceEffects: true }))
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)

    expect(screen.queryByRole("button", { name: /Reproducir|Pausar/ })).toBeNull()
    expect(screen.getByText(/sin animación/)).toBeTruthy()
    await user.click(chapterButton("Verificación de Biblioteca"))
    expect(part("library").style.opacity).toBe("1")
    expect([...stage().querySelectorAll<HTMLElement>('[data-part="book"]')].map((book) => book.style.opacity)).toEqual(["1", "1", "1"])
    expect(part("review").style.opacity).toBe("0")
  })

  it("al desmontarse no deja animaciones vivas", async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)
    await user.click(screen.getByRole("button", { name: "Reproducir" }))

    unmount()
    expect(gsap.globalTimeline.getChildren(true, true, true).filter((animation) => animation.isActive())).toEqual([])
  })
})

describe("guion de «Recorrido del sílabo»", () => {
  it("cada etapa de la lista tiene su animación, en orden y sin tramos vacíos", () => {
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} />)
    const { timeline, spans } = buildTutorial(syllabusJourney, sceneTools(stage()))

    expect(Object.keys(syllabusJourney.motions)).toEqual(syllabusJourney.chapters.map((chapter) => chapter.id))
    expect(spans).toHaveLength(5)
    spans.forEach((span, index) => {
      expect(span.still).toBeGreaterThan(span.start + 3)
      expect(span.start).toBe(index === 0 ? span.start : spans[index - 1]!.end)
    })
    expect(spans.at(-1)!.end).toBe(timeline.duration())
    expect(timeline.duration()).toBeLessThan(45)
    timeline.kill()
  })

  it("avisa si un guion pide una pieza que la escena no tiene", () => {
    expect(() => sceneTools(document.createElement("div")).part("inexistente")).toThrow("inexistente")
  })

  it("calcula la etapa y su avance según el tiempo", () => {
    const spans = [{ start: 1, still: 4, end: 5 }, { start: 5, still: 8, end: 9 }]
    expect([0, 1, 4.9, 5, 20].map((time) => chapterAt(spans, time))).toEqual([0, 0, 0, 1, 1])
    expect([0, 3, 9].map((time) => chapterProgress(spans[0]!, time))).toEqual([0, 0.5, 1])
  })
})

vi.setConfig({ testTimeout: 15000 })
