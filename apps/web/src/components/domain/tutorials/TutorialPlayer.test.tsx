import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { gsap } from "gsap"
import { afterEach, describe, expect, it, vi } from "vitest"
import { accessibilitySettings } from "@/composables/useAccessibility"
import { renderWithProviders } from "@/test/render"
import { durationText, TUTORIALS, tutorialsFor } from "./catalog"
import { buildTutorial, chapterAt, chapterProgress } from "./buildTutorial"
import { sceneTools } from "./motion"
import { silent } from "./sound"
import { syllabusJourney } from "./syllabus-journey"
import { adminProcess } from "./admin-process"
import { coordinationCorrection } from "./coordination-correction"
import { libraryVerification } from "./library-verification"
import { teacherSyllabus } from "./teacher-syllabus"
import TutorialPlayer from "./TutorialPlayer"
import { SCRIPTS } from "./TutorialShow"

const stage = (): HTMLElement => document.querySelector<HTMLElement>("[data-tutorial-stage]")!
const part = (name: string): HTMLElement => stage().querySelector<HTMLElement>(`[data-part="${name}"]`)!
const chapterButton = (name: string): HTMLElement => screen.getByRole("button", { name })
const currentChapter = (): string | null | undefined => document.querySelector('[aria-current="step"]')?.textContent

describe("reproductor de tutoriales", () => {
  afterEach(() => act(() => accessibilitySettings.reset()))

  it("no empieza solo: muestra el título, la primera etapa y «Reproducir»", () => {
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)

    expect(screen.getByRole("group", { name: "Recorrido del sílabo" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Reproducir" })).toBeTruthy()
    expect(screen.getByText("El docente completa las secciones del sílabo y lo envía a revisión", { ignore: '[data-part="caption"]' })).toBeTruthy()
    expect(stage().getAttribute("aria-hidden")).toBe("true")
  })

  it("abierto desde su tarjeta empieza solo, salvo con «Reducir efectos»", () => {
    const { unmount } = renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} autoPlay />)
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy()
    unmount()

    act(() => accessibilitySettings.update({ reduceEffects: true }))
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} autoPlay />)
    expect(screen.queryByRole("button", { name: /Reproducir|Pausar/ })).toBeNull()
  })

  it("se reproduce, se pausa y continúa con el mismo botón", async () => {
    const user = userEvent.setup()
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)

    await user.click(screen.getByRole("button", { name: "Reproducir" }))
    await user.click(screen.getByRole("button", { name: "Pausar" }))
    expect(screen.getByRole("button", { name: "Continuar" })).toBeTruthy()
  })

  it("al pulsar una etapa va a ella, la reproduce y cambia la descripción", async () => {
    const user = userEvent.setup()
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)

    await user.click(chapterButton("Verificación de Biblioteca"))
    expect(currentChapter()).toContain("Verificación de Biblioteca")
    expect(screen.getByText("Biblioteca verifica la bibliografía y la firma", { ignore: '[data-part="caption"]' })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy()
  })

  it("con «Reducir efectos» cada etapa es una imagen fija y completa, sin botón de reproducir", async () => {
    const user = userEvent.setup()
    act(() => accessibilitySettings.update({ reduceEffects: true }))
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)

    expect(screen.queryByRole("button", { name: /Reproducir|Pausar/ })).toBeNull()
    expect(screen.getByText(/sin animación/)).toBeTruthy()
    await user.click(chapterButton("Verificación de Biblioteca"))
    expect(part("library").style.opacity).toBe("1")
    expect([...stage().querySelectorAll<HTMLElement>('[data-part="book"]')].map((book) => book.style.opacity)).toEqual(["1", "1", "1"])
    expect(part("review").style.opacity).toBe("0")
  })

  it("el texto de la etapa se ve dentro de la animación, y solo el de la etapa abierta", async () => {
    const user = userEvent.setup()
    act(() => accessibilitySettings.update({ reduceEffects: true }))
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)

    await user.click(chapterButton("Firma del docente"))
    const shown = [...stage().querySelectorAll<HTMLElement>('[data-part="caption"]')].filter((caption) => caption.style.opacity === "1")
    expect(shown.map((caption) => caption.textContent)).toEqual(["El docente firma el sílabo con su certificado de firma electrónica"])
  })

  it("el sonido se silencia y la elección se recuerda", async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)
    await user.click(screen.getByRole("button", { name: "Silenciar" }))
    unmount()

    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)
    expect(screen.getByRole("button", { name: "Activar sonido" })).toBeTruthy()
    localStorage.clear()
  })

  it("los sonidos suenan al avanzar la animación, no al saltar", () => {
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)
    const played: string[] = []
    const { timeline } = buildTutorial(syllabusJourney, sceneTools(stage(), (name) => played.push(name)))

    timeline.time(timeline.duration() - 0.01, true)
    timeline.time(0, true)
    expect(played).toEqual([])
    for (let at = 0; at <= timeline.duration(); at += 0.05) timeline.time(at)
    expect(new Set(played)).toEqual(new Set(["pop", "key", "click", "status", "paper", "sign", "success"]))
    expect(played.filter((name) => name === "click")).toHaveLength(4)
    expect(played.filter((name) => name === "sign")).toHaveLength(3)
    timeline.kill()
  })

  it("al desmontarse no deja animaciones vivas", async () => {
    const user = userEvent.setup()
    const { unmount } = renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)
    await user.click(screen.getByRole("button", { name: "Reproducir" }))

    unmount()
    expect(gsap.globalTimeline.getChildren(true, true, true).filter((animation) => animation.isActive())).toEqual([])
  })
})

describe.each([teacherSyllabus, coordinationCorrection, libraryVerification, adminProcess])("tutorial $title", (tutorial) => {
  it("tiene todas sus piezas, sus etapas en orden y un final con sonido", () => {
    renderWithProviders(<TutorialPlayer tutorial={tutorial} sounds={silent} />)
    const played: string[] = []
    const { timeline, spans } = buildTutorial(tutorial, sceneTools(stage(), (name) => played.push(name)))

    expect(Object.keys(tutorial.motions)).toEqual(tutorial.chapters.map((chapter) => chapter.id))
    expect(spans.every((span) => span.still > span.start + 3)).toBe(true)
    expect(timeline.duration()).toBeLessThan(45)
    for (let at = 0; at <= timeline.duration() + 0.05; at += 0.05) timeline.time(at)
    expect(played).toContain("click")
    expect(played.at(-1)).toBe("success")
    timeline.kill()
  })
})

describe("tarjetas de los tutoriales", () => {
  it.each(Object.values(TUTORIALS))("la duración que anuncia «$title» es la de su guion", ({ id, seconds }) => {
    renderWithProviders(<TutorialPlayer tutorial={SCRIPTS[id]} sounds={silent} />)
    const { timeline } = buildTutorial(SCRIPTS[id], sceneTools(stage()))
    expect(Math.round(timeline.duration())).toBe(seconds)
    timeline.kill()
  })

  it("escribe la duración en minutos y segundos", () => {
    expect([durationText(9), durationText(42), durationText(65)]).toEqual(["0:09", "0:42", "1:05"])
  })
})

describe("tutoriales por rol", () => {
  const titles = (role: string | undefined): string[] => tutorialsFor(role).map((tutorial) => tutorial.title)

  it("cada rol ve el recorrido general y el suyo", () => {
    expect(titles("docente")).toEqual(["Recorrido del sílabo", "Elaboración de un sílabo"])
    expect(titles("coordinador")).toEqual(["Recorrido del sílabo", "Solicitud de corrección"])
    expect(titles("bibliotecario")).toEqual(["Recorrido del sílabo", "Verificación de la bibliografía"])
    expect(titles("administrador")).toEqual(["Recorrido del sílabo", "Apertura del proceso de sílabos"])
    expect(titles(undefined)).toEqual(["Recorrido del sílabo"])
  })
})

describe("guion de «Recorrido del sílabo»", () => {
  it("cada etapa de la lista tiene su animación, en orden y sin tramos vacíos", () => {
    renderWithProviders(<TutorialPlayer tutorial={syllabusJourney} sounds={silent} />)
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
