import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { AnswerProgress } from "./AnswerProgress"

describe("progreso de la respuesta", () => {
  it("nombra las herramientas de los documentos de apoyo: ver las fichas y leer", () => {
    const view = render(<AnswerProgress createdAt={new Date().toISOString()} progress={["ver_fichas", "leer_documentos", "ver_fichas"]} />)

    const steps = [...document.querySelectorAll('[aria-label="Lo que ya hizo"] li')].map((item) => item.textContent)
    expect(steps).toEqual(["Revisó las fichas de los documentos de apoyo", "Leyó los documentos de apoyo"])
    view.unmount()
  })
})
