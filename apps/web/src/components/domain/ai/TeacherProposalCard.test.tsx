import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { TeacherProposal } from "@/api/teacherAssistant"
import { TeacherProposalCard } from "./TeacherProposalCard"

const base: TeacherProposal = {
  id: "p-1",
  status: "pendiente",
  field_id: "f-1",
  field_key: "descripcion",
  field_label: "Descripción",
  target: "campo",
  space: null,
  text: "Estudia las redes.",
  basis: "El objetivo general.",
}

const entry: TeacherProposal = { ...base, field_key: "objetivos_especificos", field_label: "Objetivo 2 de Objetivos específicos", target: "entrada", space: 2 }

describe("the card of a teacher proposal", () => {
  it("says the proposal is for the whole field or for one of its spaces", () => {
    const { rerender } = render(<TeacherProposalCard proposal={base} />)
    expect(screen.getByText("Propuesta para el campo")).toBeTruthy()

    rerender(<TeacherProposalCard proposal={{ ...base, target: "espacio", space: 2 }} />)
    expect(screen.getByText("Propuesta para el espacio 2 del campo")).toBeTruthy()
  })

  it("names the list entry the proposal is for and only offers to copy it", () => {
    render(<TeacherProposalCard proposal={entry} />)

    expect(screen.getByText("Propuesta para una entrada de la lista")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Objetivo 2 de Objetivos específicos" })).toBeTruthy()
    expect(screen.getByRole("article", { name: "Propuesta para Objetivo 2 de Objetivos específicos" })).toBeTruthy()
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Copiar"])
  })

  it("says which entry a replaced proposal was for", () => {
    render(<TeacherProposalCard proposal={{ ...entry, status: "reemplazada" }} />)

    expect(screen.getByText("La propuesta para «Objetivo 2 de Objetivos específicos» se reemplazó por una más nueva")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
