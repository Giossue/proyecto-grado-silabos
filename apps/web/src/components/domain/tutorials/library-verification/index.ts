import { gsap } from "gsap"
import { clickOn, signOn, swapStatus } from "@/components/domain/tutorials/motion"
import { showRoute } from "@/components/domain/tutorials/routeMotion"
import { beginStep, closeDialog, endStep, hold, mark, markAll, openDialog } from "@/components/domain/tutorials/taskMotion"
import type { Tutorial } from "@/components/domain/tutorials/types"
import { LibraryVerificationScene, STATIONS } from "./Scene"

const TOTAL = STATIONS.length

export const libraryVerification: Tutorial = {
  id: "verificar-la-bibliografia",
  title: "Verificación de la bibliografía",
  description: "Revisión de los libros, solicitud de corrección y firma",
  chapters: [
    { id: "open", title: "Apertura de la revisión", caption: "«Revisiones de biblioteca» reúne los sílabos de todas las carreras aprobados por Coordinación. Pulse uno para revisarlo." },
    { id: "check", title: "Revisión de los libros", caption: "Verifique que cada libro conste en la biblioteca y que sus datos sean correctos" },
    { id: "request", title: "Solicitud de corrección", caption: "Si hay un error, pulse «Solicitar corrección» y marque el libro observado con sus motivos" },
    { id: "sign", title: "Firma de la bibliografía", caption: "Si todo es correcto, pulse «Firmar bibliografía». Después firma el docente." },
  ],
  Scene: LibraryVerificationScene,
  opening: (tools) => gsap.timeline().add(showRoute(tools)),
  motions: {
    open: (tools) => ({
      main: gsap.timeline().add(beginStep(tools, 0, "queue")).add(hold(1.8)).add(clickOn(tools, "queue-row-0")).add(hold(0.9)),
      exit: endStep(tools, 0, TOTAL, "queue"),
    }),
    check: (tools) => ({
      main: gsap.timeline().add(beginStep(tools, 1, "books")).add(markAll(tools, "books-check", 0.7), "+=0.6").add(mark(tools, "books-wrong"), "+=0.4").add(hold(1.6)),
      exit: endStep(tools, 1, TOTAL),
    }),
    request: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 2))
        .add(clickOn(tools, "books-request"), "+=0.4")
        .add(openDialog(tools, "books", "request-dialog"), "-=0.2")
        .add(mark(tools, "wrong-book"), "+=0.5")
        .add(mark(tools, "reason"), "+=0.4")
        .add(clickOn(tools, "confirm-request"), "+=0.4")
        .add(closeDialog(tools, "books", "request-dialog"), "-=0.1")
        .add(swapStatus(tools, "books-status"))
        .add(hold(1.1)),
      exit: endStep(tools, 2, TOTAL, "books"),
    }),
    sign: (tools) => ({
      main: gsap
        .timeline()
        .add(beginStep(tools, 3, "verified"))
        .add(markAll(tools, "verified-check", 0.35), "+=0.3")
        .add(clickOn(tools, "verified-sign"), "+=0.3")
        .add(signOn(tools, "signature"), "-=0.2")
        .add(swapStatus(tools, "verified-status"))
        .add(endStep(tools, 3, TOTAL).eventCallback("onStart", () => tools.sound("success")))
        .add(hold(1.6)),
    }),
  },
}
