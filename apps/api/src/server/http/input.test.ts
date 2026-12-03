// @vitest-environment node
import { describe, expect, it } from "vitest"
import { bodyInput, inputValue, requestInput } from "./input"

function post(body: unknown, query = ""): Request {
  return new Request(`http://localhost:3000/api/v1/x${query}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
}

describe("bodyInput", () => {
  it("trims every string and turns empty ones into null, like TrimStrings and ConvertEmptyStringsToNull", async () => {
    expect(await bodyInput(post({ title: "  Hola  ", note: "   ", list: [" a ", ""] }, "?screen=%20panel%20"))).toEqual({
      title: "Hola",
      note: null,
      list: { "0": "a", "1": null },
      screen: "panel",
    })
  })

  it("keeps the spaces of the keys that Laravel never trims but still turns empty strings into null", async () => {
    const text = { type: "text", text: " Hola " }
    const input = await bodyInput(
      post({ content: { text: " a " }, value: " b ", values: [" c "], sections: [{ title: " T ", fields: [{ key: " k ", content: { content: [text, { text: "" }] } }] }] }),
    )
    expect(input).toEqual({
      content: { text: " a " },
      value: " b ",
      values: { "0": " c " },
      sections: { "0": { title: "T", fields: { "0": { key: "k", content: { content: { "0": { type: "text", text: " Hola " }, "1": { text: null } } } } } } },
    })
  })

  it("keeps the template block code of «Código» and its draft exactly as written, empty strings included", async () => {
    const text = { tipo: "parrafo", contenido: [{ texto: " en las clases " }, { texto: "" }] }
    const body = {
      block_draft: { title: " Sílabo ", sections: [{ title: " T ", fields: [{ label: "", content: { content: [{ type: "text", text: "FACULTAD: " }] } }] }] },
      block_source: { titulo: " Ética ", campos: [{ etiqueta: "", contenido: [text] }], diseño: [{ tipo: "tabla", filas: [{ celdas: [{ texto: "FACULTAD: " }] }] }] },
      block_catalog: { colores: { azul: " #4F81BD" } },
      block_code: { unidades: { label: " Unidades ", layout: [{ type: "text", text: " x " }], value: { a: { title: "" } } } },
    }
    expect(await bodyInput(post(body))).toEqual(JSON.parse(JSON.stringify(body), (_key, value: unknown) => (Array.isArray(value) ? Object.fromEntries(value.map((item, index) => [String(index), item])) : value)))
  })

  it("keeps the variables and presets of a template draft exactly as written", async () => {
    const body = { version: 1, title: " Sílabo ", variables: { sede: { etiqueta: " Sede ", fuente: "identificacion.campus_docente", ejemplo: " Matriz ", igual_a: "" } }, presets: [{ key: "base", label: " Base ", field: "descripcion" }], contenidos_predefinidos: [{ clave: "otro", etiqueta: " Otro " }] }
    expect(await requestInput(post(body))).toEqual({
      version: 1,
      title: "Sílabo",
      variables: body.variables,
      presets: { "0": body.presets[0] },
      contenidos_predefinidos: { "0": body.contenidos_predefinidos[0] },
    })
  })

  it("keeps the spaces of the field contents in the template assistant draft and trims the rest of it", async () => {
    const body = { message: " Agrega ", draft: [{ title: " T ", fields: [{ label: " Firmas ", content: { content: [{ type: "text", text: "Fecha de entrega: " }, { type: "text", text: "" }] } }] }] }
    expect(await bodyInput(post(body))).toEqual({
      message: "Agrega",
      draft: { "0": { title: "T", fields: { "0": { label: "Firmas", content: { content: { "0": { type: "text", text: "Fecha de entrega: " }, "1": { type: "text", text: null } } } } } } },
    })
  })

  describe("tables of a saved template", () => {
    const cell = (text: string) => ({ type: "tableCell", attrs: { textColor: " #FFFFFF " }, content: [{ type: "paragraph", content: [{ type: "text", text }, { type: "variable", attrs: { id: " nombre_facultad " } }] }] })
    const table = (...texts: string[]) => ({
      title: " Sílabo ",
      block_changes: {
        identificacion: {
          label: " Identificación ",
          props: { titulo: { title: " Título " } },
          value: { tipo: { title: " Tipo ", help: " Ayuda " } },
          rules: [{ code: " r1 ", message: " Falta " }],
          layout: [{ type: "table", content: [{ type: "tableRow", content: texts.map(cell) }] }],
        },
      },
    })
    it("keeps the spaces of the texts in their cells and still turns empty ones into null", async () => {
      const input = await requestInput(post(table("FACULTAD: ", "Tipo de discapacidad: ", " ", "")))

      const texts = [0, 1, 2, 3].map((index) => inputValue(input, `block_changes.identificacion.layout.0.content.0.content.${index}.content.0.content.0.text`))
      expect(texts).toEqual(["FACULTAD: ", "Tipo de discapacidad: ", " ", null])
    })

    it("still trims the labels, titles, help, rules, attributes and the rest of the request", async () => {
      const input = await requestInput(post(table("FACULTAD:")))

      expect(input).toEqual({
        title: "Sílabo",
        block_changes: {
          identificacion: {
            label: "Identificación",
            props: { titulo: { title: "Título" } },
            value: { tipo: { title: "Tipo", help: "Ayuda" } },
            rules: { "0": { code: "r1", message: "Falta" } },
            layout: {
              "0": {
                type: "table",
                content: { "0": { type: "tableRow", content: { "0": { type: "tableCell", attrs: { textColor: "#FFFFFF" }, content: { "0": { type: "paragraph", content: { "0": { type: "text", text: "FACULTAD:" }, "1": { type: "variable", attrs: { id: "nombre_facultad" } } } } } } } } },
              },
            },
          },
        },
      })
    })
  })

  it("still trims a «code» or «draft» key of other requests", async () => {
    expect(await bodyInput(post({ code: " MAT101 ", draft: { title: " T " } }))).toEqual({ code: "MAT101", draft: { title: "T" } })
  })
})
