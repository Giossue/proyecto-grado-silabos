import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { AnswerProgress } from "./AnswerProgress"

describe("progreso de la respuesta", () => {
  it("nombra las herramientas de los documentos de apoyo: buscar, ver el índice y leer páginas", () => {
    const view = render(<AnswerProgress createdAt={new Date().toISOString()} progress={["buscar_en_documentos", "ver_indice_documento", "leer_paginas_documento", "ver_indice_documento"]} />)

    const steps = [...document.querySelectorAll('[aria-label="Lo que ya hizo"] li')].map((item) => item.textContent)
    expect(steps).toEqual(["Buscó en los documentos de apoyo", "Revisó el índice de los documentos de apoyo", "Leyó páginas de los documentos de apoyo"])
    view.unmount()
  })
})
