// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialTemplate } from "../ai/testing"
import { profileFields, profileProgress, profileTemplates, type ProfileContext } from "./subjectProfileFields"
import { goldenTemplate } from "./testing"

const SUBJECT = "01a1c5bc-7cbf-7091-860c-63a02b91e998"
const doc = (...content: unknown[]) => ({ type: "doc", content })
const contents = { vacio: doc({ type: "paragraph" }), puesta: doc({ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Aula" }], value: null } }] }) }

const context = (): ProfileContext => {
  const golden = goldenTemplate()
  const fields = Object.entries(contents).map(([key, content]) => ({ id: key, blockId: "b", key, label: key, responsible: "carrera", content }))
  const template = { ...golden, sections: [{ ...golden.sections[0]!, blocks: [{ id: "b", key: "prueba", title: "Prueba", position: 1, fields }] }] }
  return { template, definition: template.definition }
}

describe("lo que recibe el docente en un campo de la carrera", () => {
  it("un campo vacío lo edita el docente", () => {
    const { vacio } = profileTemplates(context())
    expect(vacio).toMatchObject({ type: "doc", attrs: { teacherEdits: true } })
    expect(JSON.stringify(vacio)).not.toContain("response")
  })

  it("una respuesta que puso Administración en la plantilla la contesta el docente", () => {
    const { puesta } = profileTemplates(context())
    expect(JSON.stringify(puesta)).toContain("response")
    expect((puesta as { attrs?: unknown }).attrs).toBeUndefined()
  })
})

describe("avance del proyecto de carrera de una materia", () => {
  it("ningún campo queda pendiente", () => {
    const template = officialTemplate()
    const official = { template, definition: template.definition }
    const total = profileFields(official).length

    expect(total).toBeGreaterThan(0)
    expect(profileProgress(official, [SUBJECT]).get(SUBJECT)).toEqual({ filled: total, total })
  })
})
