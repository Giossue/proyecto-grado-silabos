import { gsap } from "gsap"
import { clickOn, type SceneTools } from "@/components/domain/tutorials/motion"
import { showRoute } from "@/components/domain/tutorials/routeMotion"
import { beginStep, closeDialog, endStep, hold, markAll, openDialog } from "@/components/domain/tutorials/taskMotion"
import type { Tutorial } from "@/components/domain/tutorials/types"
import { AdminProcessScene, STATIONS } from "./Scene"

const TOTAL = STATIONS.length

const swapDialogs = (tools: SceneTools): gsap.core.Timeline =>
  gsap
    .timeline()
    .to(tools.part("period-dialog"), { x: tools.em(-5), autoAlpha: 0, duration: 0.25, ease: "power2.in" })
    .fromTo(tools.part("process-dialog"), { x: tools.em(5), autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.45, ease: "expo.out" })

export const adminProcess: Tutorial = {
  id: "abrir-el-proceso",
  title: "Apertura del proceso de sílabos",
  description: "Requisitos, fechas y apertura para todas las carreras",
  chapters: [
    { id: "setup", title: "Requisitos previos", caption: "«Antes de empezar» indica los requisitos pendientes para abrir el proceso" },
    { id: "period", title: "Periodo académico", caption: "En «Periodos académicos», pulse «Nuevo periodo académico» y defina las fechas de clases" },
    { id: "process", title: "Fechas de elaboración", caption: "Defina el inicio de la elaboración y la fecha límite de entrega, dentro del periodo" },
    { id: "running", title: "Proceso en curso", caption: "El proceso se abre en todas las carreras activas, con un sílabo por cada paralelo con docente" },
  ],
  Scene: AdminProcessScene,
  opening: (tools) => gsap.timeline().add(showRoute(tools)),
  motions: {
    setup: (tools) => ({
      main: gsap.timeline().add(beginStep(tools, 0, "setup")).add(markAll(tools, "requirement", 0.45), "+=0.4").add(hold(1.1)),
      exit: endStep(tools, 0, TOTAL, "setup"),
    }),
    period: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 1, "periods"))
        .add(clickOn(tools, "new-period"), "+=0.6")
        .add(openDialog(tools, "periods", "period-dialog"), "-=0.2")
        .add(markAll(tools, "period-date", 0.7), "+=0.5")
        .add(hold(1.2)),
      exit: gsap.timeline().add(clickOn(tools, "period-next")).add(swapDialogs(tools), "-=0.2").add(endStep(tools, 1, TOTAL), "<"),
    }),
    process: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 2))
        .add(markAll(tools, "process-date", 0.7), "+=0.4")
        .add(clickOn(tools, "open-process"), "+=0.7")
        .add(hold(0.6)),
      exit: gsap.timeline().add(closeDialog(tools, "periods", "process-dialog")).add(endStep(tools, 2, TOTAL, "periods"), "-=0.1"),
    }),
    running: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 3, "running"))
        .fromTo(tools.part("progress"), { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power2.out" })
        .add(markAll(tools, "created", 0.2))
        .add(endStep(tools, 3, TOTAL).eventCallback("onStart", () => tools.sound("success")))
        .add(hold(2)),
    }),
  },
}
