import { gsap } from "gsap"
import { clickOn, swapStatus, typeLines } from "@/components/domain/tutorials/motion"
import { showRoute } from "@/components/domain/tutorials/routeMotion"
import { beginStep, closeDialog, endStep, hold, mark, openDialog } from "@/components/domain/tutorials/taskMotion"
import type { Tutorial } from "@/components/domain/tutorials/types"
import { CoordinationCorrectionScene, STATIONS } from "./Scene"

const TOTAL = STATIONS.length

export const coordinationCorrection: Tutorial = {
  id: "solicitar-una-correccion",
  title: "Solicitud de corrección",
  description: "Cómo registrar observaciones y devolver el sílabo al docente",
  chapters: [
    { id: "open", title: "Apertura de la revisión", caption: "En «Cola de revisión» figuran los sílabos enviados por los docentes. Pulse uno para revisarlo." },
    { id: "comment", title: "Comentarios en el documento", caption: "El ícono de comentar al lado de cada campo registra una observación" },
    { id: "request", title: "Solicitud al docente", caption: "Pulse «Solicitar corrección». Si hay comentarios, la nota general es opcional." },
    { id: "answer", title: "Corrección del docente", caption: "El docente ve cada comentario junto a su campo, lo atiende y reenvía el sílabo" },
  ],
  Scene: CoordinationCorrectionScene,
  opening: (tools) => gsap.timeline().add(showRoute(tools)),
  motions: {
    open: (tools) => ({
      main: gsap.timeline().add(beginStep(tools, 0, "queue")).add(hold(1.6)).add(clickOn(tools, "queue-row-0")).add(hold(0.9)),
      exit: endStep(tools, 0, TOTAL, "queue"),
    }),
    comment: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 1, "document"))
        .add(clickOn(tools, "comment-1"), "+=0.6")
        .add(openDialog(tools, "document", "comment-dialog"), "-=0.2")
        .add(typeLines(tools, tools.parts("comment-text"), 1.3), "+=0.2")
        .add(clickOn(tools, "save-comment"), "+=0.2")
        .add(closeDialog(tools, "document", "comment-dialog"), "-=0.1")
        .add(mark(tools, "commented"))
        .add(hold(1)),
      exit: endStep(tools, 1, TOTAL),
    }),
    request: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 2))
        .add(clickOn(tools, "request"), "+=0.4")
        .add(openDialog(tools, "document", "request-dialog"), "-=0.2")
        .add(clickOn(tools, "confirm-request"), "+=1.3")
        .add(closeDialog(tools, "document", "request-dialog"), "-=0.1")
        .add(swapStatus(tools, "document-status"))
        .add(hold(1.1)),
      exit: endStep(tools, 2, TOTAL, "document"),
    }),
    answer: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 3, "answer"))
        .add(mark(tools, "answer-comment"), "+=0.1")
        .add(typeLines(tools, tools.parts("answer-text"), 1.4), "+=0.6")
        .add(clickOn(tools, "resend"), "+=0.3")
        .add(swapStatus(tools, "answer-status"), "-=0.1")
        .add(endStep(tools, 3, TOTAL).eventCallback("onStart", () => tools.sound("success")))
        .add(hold(1.6)),
    }),
  },
}
