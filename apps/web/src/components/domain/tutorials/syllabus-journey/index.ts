import { gsap } from "gsap"
import { appear, clickOn, foldIntoPaper, openFromStation, signOn, swapStatus, typeLines, type SceneTools } from "@/components/domain/tutorials/motion"
import { arriveAt, deliverTo, finishStation, showRoute } from "@/components/domain/tutorials/routeMotion"
import type { ChapterMotion, Tutorial } from "@/components/domain/tutorials/types"
import { STATIONS, SyllabusJourneyScene } from "./SyllabusJourneyScene"

const TOTAL = STATIONS.length

const turnSection = (tools: SceneTools, index: number): gsap.core.Timeline => {
  const sections = tools.parts("section")
  return gsap
    .timeline()
    .add(appear(tools.parts("step-done")[index - 1]!, { onStart: () => tools.sound("pop") }))
    .to(tools.parts("step-link")[index - 1]!, { scaleX: 1, duration: 0.3 }, "<")
    .to(sections[index - 1]!, { xPercent: -12, autoAlpha: 0, duration: 0.25, ease: "power2.in" }, "<")
    .fromTo(sections[index]!, { xPercent: 12, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 0.35, ease: "power3.out" })
}

const draft = (tools: SceneTools): ChapterMotion => ({
  main: gsap
    .timeline()
    .add(arriveAt(tools, 0))
    .add(openFromStation(tools, "draft", "station-0"), "<0.2")
    .add(typeLines(tools, tools.parts("typed"), 0.95))
    .add(turnSection(tools, 1), "+=0.2")
    .fromTo(tools.parts("week"), { scaleX: 0 }, { scaleX: 1, duration: 0.5, stagger: 0.12, ease: "power2.out" }, "<0.45")
    .add(turnSection(tools, 2), "+=0.25")
    .fromTo(tools.parts("grade"), { scaleY: 0 }, { scaleY: 1, duration: 0.45, stagger: 0.09, ease: "back.out(1.4)" }, "<0.45")
    .add(turnSection(tools, 3), "+=0.25")
    .fromTo(tools.parts("draft-book"), { x: tools.em(2), autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.4, stagger: 0.15 }, "<0.4")
    .add(appear(tools.parts("step-done")[3]!, { onStart: () => tools.sound("pop") }))
    .add(clickOn(tools, "send"), "+=0.15")
    .add(swapStatus(tools, "draft-status"), "-=0.2")
    .to({}, { duration: 0.9 }),
  exit: deliverTo(tools, "draft", 1, TOTAL),
})

const review = (tools: SceneTools): ChapterMotion => {
  const blocks = tools.parts("review-block")
  const checks = tools.parts("review-check")
  const scan = tools.part("scan")
  const reading = gsap.timeline().to(scan, { autoAlpha: 1, duration: 0.2 })
  blocks.forEach((block, index) => {
    reading.to(scan, { y: block.offsetTop - tools.em(0.3), duration: 0.5, ease: "power2.inOut" }).add(appear(checks[index]!, { onStart: () => tools.sound("pop") }), "+=0.3")
  })
  reading.to(scan, { autoAlpha: 0, duration: 0.2 })
  return {
    main: gsap
      .timeline()
      .add(arriveAt(tools, 1))
      .add(openFromStation(tools, "review", "station-1"), "<0.1")
      .add(reading)
      .add(clickOn(tools, "approve"), "+=0.4")
      .add(signOn(tools, "review-signature"), "-=0.2")
      .add(swapStatus(tools, "review-status"), "-=0.2")
      .to({}, { duration: 1 }),
    exit: deliverTo(tools, "review", 2, TOTAL),
  }
}

const library = (tools: SceneTools): ChapterMotion => ({
  main: gsap
    .timeline()
    .add(arriveAt(tools, 2))
    .add(openFromStation(tools, "library", "station-2"), "<0.1")
    .fromTo(tools.parts("book"), { x: tools.em(3), autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.45, stagger: 0.14, ease: "power3.out" }, "-=0.3")
    .add(appear(tools.parts("book-check"), { stagger: { each: 0.5, onStart: () => tools.sound("pop") } }), "+=0.2")
    .add(clickOn(tools, "sign-library"), "+=0.2")
    .add(signOn(tools, "library-signature"), "-=0.2")
    .add(swapStatus(tools, "library-status"), "-=0.2")
    .to({}, { duration: 1 }),
  exit: deliverTo(tools, "library", 3, TOTAL),
})

const signing = (tools: SceneTools): ChapterMotion => ({
  main: gsap
    .timeline()
    .add(arriveAt(tools, 3))
    .add(openFromStation(tools, "signing", "station-3"), "<0.1")
    .fromTo(tools.part("certificate"), { y: tools.em(-5), autoAlpha: 0, rotation: -8 }, { y: 0, autoAlpha: 1, rotation: 0, duration: 0.7, ease: "bounce.out", onStart: () => tools.sound("paper") }, "+=0.2")
    .add(appear(tools.parts("key"), { stagger: { each: 0.09, onStart: () => tools.sound("key") }, duration: 0.15 }), "+=0.3")
    .add(clickOn(tools, "finish"), "+=0.3")
    .to({}, { duration: 0.5 }),
  exit: gsap.timeline().add(foldIntoPaper(tools, "signing")).add(finishStation(tools, TOTAL - 1), "-=0.2"),
})

const approved = (tools: SceneTools): ChapterMotion => {
  const burst = gsap.timeline()
  tools.parts("confetti").forEach((piece, index, all) => {
    const angle = (index / all.length) * Math.PI * 2
    const reach = tools.em(index % 2 === 0 ? 22 : 17)
    burst
      .to(piece, { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach * 0.65, rotation: 200 + index * 30, duration: 1.4, ease: "power2.out" }, 0)
      .to(piece, { autoAlpha: 1, duration: 0.05 }, 0)
      .to(piece, { autoAlpha: 0, duration: 0.6 }, 0.8)
  })
  return {
    main: gsap
      .timeline()
      .to(tools.part("paper"), { scale: 2.6, autoAlpha: 0, duration: 0.35, ease: "power2.in" })
      .fromTo(tools.part("approved"), { scale: 0.4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: "expo.out" }, "-=0.15")
      .add(signOn(tools, "final-signature-0", 0.7))
      .add(signOn(tools, "final-signature-1", 0.7), "<0.25")
      .add(signOn(tools, "final-signature-2", 0.7), "<0.25")
      .fromTo(tools.part("seal"), { scale: 2.4, autoAlpha: 0, rotation: -25 }, { scale: 1, autoAlpha: 1, rotation: 0, duration: 0.45, ease: "power4.in", onComplete: () => tools.sound("success") })
      .add(burst)
      .to({}, { duration: 1.2 }),
  }
}

export const syllabusJourney: Tutorial = {
  id: "recorrido-del-silabo",
  title: "Recorrido del sílabo",
  description: "Etapas del sílabo, desde su elaboración hasta su aprobación",
  chapters: [
    { id: "draft", title: "Elaboración", caption: "El docente completa las secciones del sílabo y lo envía a revisión" },
    { id: "review", title: "Revisión de Coordinación", caption: "Coordinación revisa el documento y lo firma. Si encuentra observaciones, solicita una corrección." },
    { id: "library", title: "Verificación de Biblioteca", caption: "Biblioteca verifica la bibliografía y la firma" },
    { id: "signing", title: "Firma del docente", caption: "El docente firma el sílabo con su certificado de firma electrónica" },
    { id: "approved", title: "Aprobación", caption: "El sílabo queda aprobado con las tres firmas y se descarga en PDF" },
  ],
  Scene: SyllabusJourneyScene,
  opening: (tools) => gsap.timeline().add(showRoute(tools)),
  motions: { draft, review, library, signing, approved },
}
