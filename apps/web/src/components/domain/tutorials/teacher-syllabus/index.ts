import { gsap } from "gsap"
import { appear, clickOn, swapStatus, typeLines } from "@/components/domain/tutorials/motion"
import { showRoute } from "@/components/domain/tutorials/routeMotion"
import { beginStep, closeDialog, endStep, fadeText, hold, mark, openDialog } from "@/components/domain/tutorials/taskMotion"
import type { Tutorial } from "@/components/domain/tutorials/types"
import { STATIONS, TeacherSyllabusScene } from "./Scene"

const TOTAL = STATIONS.length

export const teacherSyllabus: Tutorial = {
  id: "elaborar-un-silabo",
  title: "Elaboración de un sílabo",
  description: "Desde la apertura del sílabo hasta su envío a revisión",
  chapters: [
    { id: "open", title: "Apertura del sílabo", caption: "En «Mis sílabos», pulse la materia. El punto rojo indica que requiere su atención." },
    { id: "answer", title: "Respuestas por sección", caption: "Responda las preguntas; las que llevan asterisco son obligatorias. Todo se guarda automáticamente." },
    { id: "pick", title: "Opciones disponibles", caption: "Si un campo tiene «Opciones», inserte una y modifíquela si es necesario" },
    { id: "submit", title: "Envío a revisión", caption: "Al terminar la última sección, pulse «Enviar» y confirme. El sílabo pasa a Coordinación." },
  ],
  Scene: TeacherSyllabusScene,
  opening: (tools) => gsap.timeline().add(showRoute(tools)),
  motions: {
    open: (tools) => ({
      main: gsap.timeline().add(beginStep(tools, 0, "cards")).add(hold(1.6)).add(clickOn(tools, "card-0")).add(hold(0.9)),
      exit: endStep(tools, 0, TOTAL, "cards"),
    }),
    answer: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 1, "form"))
        .add(typeLines(tools, tools.parts("form-typed"), 1.2), "+=0.3")
        .add(mark(tools, "form-saved"), "+=0.2")
        .add(clickOn(tools, "next"), "+=0.5")
        .add(appear(tools.parts("form-step-done")[0]!, { onStart: () => tools.sound("pop") }), "-=0.2")
        .to(tools.parts("form-step-link")[0]!, { scaleX: 1, duration: 0.4 }, "<")
        .add(hold(0.9)),
      exit: endStep(tools, 1, TOTAL, "form"),
    }),
    pick: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 2, "options"))
        .add(clickOn(tools, "options-button"), "+=0.5")
        .add(mark(tools, "options-menu"), "-=0.3")
        .add(clickOn(tools, "option"), "+=0.5")
        .to(tools.part("options-menu"), { autoAlpha: 0, duration: 0.2 }, "-=0.2")
        .add(fadeText(tools, "picked"))
        .add(hold(1.3)),
      exit: endStep(tools, 2, TOTAL, "options"),
    }),
    submit: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 3, "sending"))
        .add(appear(tools.parts("sending-step-done")[3]!, { onStart: () => tools.sound("pop") }), "+=0.3")
        .add(clickOn(tools, "submit"), "+=0.3")
        .add(openDialog(tools, "sending", "confirm"), "-=0.2")
        .add(clickOn(tools, "confirm-send"), "+=0.6")
        .add(closeDialog(tools, "sending", "confirm"), "-=0.1")
        .add(swapStatus(tools, "sending-status"))
        .add(endStep(tools, 3, TOTAL).eventCallback("onStart", () => tools.sound("success")))
        .add(hold(1.6)),
    }),
  },
}
