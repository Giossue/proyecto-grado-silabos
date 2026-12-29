// @vitest-environment node
import { describe, expect, it } from "vitest"
import { bodyInput, cleanJson, inputValue, phpQuery, requestInput } from "./input"

function post(body: unknown, query = ""): Request {
  return new Request(`http://localhost:3000/api/v1/x${query}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
}

describe("text that PostgreSQL cannot store", () => {
  const NUL = "\u0000"
  const HALF = "\ud83d"

  it("drops U+0000 and lone surrogates from values and keys, and keeps whole emoji", async () => {
    const body = { title: `Ho${NUL}la ${HALF}`, content: { text: ` a${HALF} 😀 ` }, [`no${NUL}ta`]: [`x\udc00`], variables: { [`se${HALF}de`]: NUL }, empty: NUL }
    expect(await requestInput(post(body))).toEqual({ title: "Hola", content: { text: " a 😀 " }, nota: { "0": "x" }, variables: { sede: "" }, empty: null })
  })

  it("cleans the address and the text fields of a form the same way", async () => {
    expect(phpQuery(new URL("http://localhost/?q=a%00b&li%00st[k%00]=%00c"))).toEqual({ q: "ab", list: { k: "c" } })
    const form = new FormData()
    form.set("nombre", `Gu${NUL}ía 😀`)
    expect(await requestInput(new Request("http://localhost/x", { method: "POST", body: form }))).toEqual({ nombre: "Guía 😀" })
  })

  it("does not let a hidden character bring back a reserved name", async () => {
    expect(Object.keys(phpQuery(new URL("http://localhost/?__pro%00to__[x]=1&ok=1")))).toEqual(["ok"])
    expect(Object.keys(await requestInput(post({ [`__pro${NUL}to__`]: { x: 1 }, ok: 1 })))).toEqual(["ok"])
  })

  it("leaves passwords, tokens and signatures exactly as sent", async () => {
    const body = { password: `a${NUL}b`, password_confirmation: `a${NUL}b`, token: `t${NUL}`, signature: { statement: `s${NUL}`, cms: "x" } }
    expect(await requestInput(post(body))).toEqual(body)
  })

  it("cleans a decoded JSON without changing its lists, numbers or spaces", () => {
    expect(cleanJson({ valor: [` a${NUL} `, 1, null, true, { [`k${HALF}`]: `${HALF}😀` }] })).toEqual({ valor: [" a ", 1, null, true, { k: "😀" }] })
  })
})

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

  it("keeps the block code of a template draft exactly as written, empty strings included", async () => {
    const body = {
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

  it("still trims a «code» or «draft» key of other requests, field contents of a «draft» list included", async () => {
    expect(await bodyInput(post({ code: " MAT101 ", draft: { title: " T " } }))).toEqual({ code: "MAT101", draft: { title: "T" } })
    expect(await bodyInput(post({ draft: [{ fields: [{ content: { content: [{ type: "text", text: "Fecha de entrega: " }] } }] }] }))).toEqual({
      draft: { "0": { fields: { "0": { content: { content: { "0": { type: "text", text: "Fecha de entrega:" } } } } } } },
    })
  })
})
