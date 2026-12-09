import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderChatMarkdown, type ChatMarkdownOptions } from "@/components/domain/ai/chatMarkdown"

const view = (text: string, options?: ChatMarkdownOptions) => render(<div>{renderChatMarkdown(text, options)}</div>).container

describe("renderChatMarkdown", () => {
  it("convierte listas, numeradas y negritas sin interpretar HTML", () => {
    const container = view("**Unidad 1**\n- Tema uno\n- Tema dos\n\n1. Primero\n2. Segundo\n<script>alert(1)</script>")

    expect(container.querySelector("strong")!.textContent).toBe("Unidad 1")
    expect([...container.querySelectorAll("ul li")].map((item) => item.textContent)).toEqual(["Tema uno", "Tema dos"])
    expect(container.querySelectorAll("ol li")).toHaveLength(2)
    expect(container.querySelector("script")).toBeNull()
    expect(container.textContent).toContain("<script>alert(1)</script>")
  })

  it("la lista numerada deja margen para números de dos cifras, que si no se cortan por la izquierda", () => {
    const container = view(Array.from({ length: 12 }, (_, index) => `${index + 1}. Sección ${index + 1}`).join("\n"))

    expect(container.querySelectorAll("ol li")).toHaveLength(12)
    expect(container.querySelector("ol")!.classList).toContain("pl-8")
  })

  it("pinta igual que antes los párrafos, las negritas, las listas, los títulos y los números entre corchetes", () => {
    const container = view("Intro uno\nsigue\n\n**Unidad 1**\n- Tema a\n* Tema b\n\n1. Primero\n2) Segundo\n## Título\nFinal con **negrita** y [1].")

    expect(container.firstElementChild!.innerHTML).toBe(
      '<p>Intro uno sigue</p><p><strong>Unidad 1</strong></p><ul class="list-disc pl-5"><li>Tema a</li><li>Tema b</li></ul><ol class="list-decimal pl-8"><li>Primero</li><li>Segundo</li></ol><p class="font-semibold">Título</p><p>Final con <strong>negrita</strong> y [1].</p>',
    )
  })

  it("con la opción italic, pinta *texto* en cursiva, sin confundirlo con la negrita, una viñeta o un asterisco suelto", () => {
    const container = view("Límites *(scielo.org)* y **Derivadas**\n* Tema con *nota*.\n\n2 * 3 * 4 y un * solo", { italic: true })

    expect([...container.querySelectorAll("em")].map((item) => item.textContent)).toEqual(["(scielo.org)", "nota"])
    expect([...container.querySelectorAll("strong")].map((item) => item.textContent)).toEqual(["Derivadas"])
    expect([...container.querySelectorAll("ul li")].map((item) => item.textContent)).toEqual(["Tema con nota."])
    expect(container.textContent).not.toContain("*(")
    expect(container.textContent).toContain("2 * 3 * 4 y un * solo")
  })

  it("con la opción italic, deja como texto los asteriscos pegados a números o signos", () => {
    for (const text of ["2*3*4", "Campos marcados con (*) y el título (*) también", "*.pdf,*.docx"]) {
      const container = view(text, { italic: true })
      expect(container.querySelector("em")).toBeNull()
      expect(container.textContent).toBe(text)
    }
  })

  it("una negrita con un asterisco dentro sigue en negrita, con o sin cursivas", () => {
    for (const options of [undefined, { italic: true }]) {
      const container = view("**a*b**", options)
      expect(container.querySelector("strong")!.textContent).toBe("a*b")
      expect(container.querySelector("em")).toBeNull()
    }
  })

  it("sin la opción italic, *texto* queda como antes", () => {
    const container = view("Una *nota* y 2*3*4")

    expect(container.querySelector("em")).toBeNull()
    expect(container.textContent).toBe("Una *nota* y 2*3*4")
  })

  it("pinta una lista dentro de otra cuando la línea va sangrada bajo un elemento", () => {
    const container = view("- **Límite de una función**\n  - Límites laterales\n  - Indeterminaciones\n- **Continuidad**\n    1. Concepto\n\n  - sin lista antes")

    const top = [...container.querySelectorAll(":scope > div > ul")][0]!
    const items = [...top.children]
    expect(items).toHaveLength(2)
    expect([...items[0]!.querySelectorAll("ul > li")].map((item) => item.textContent)).toEqual(["Límites laterales", "Indeterminaciones"])
    expect(items[0]!.querySelector("strong")!.textContent).toBe("Límite de una función")
    expect([...items[1]!.querySelectorAll("ol > li")].map((item) => item.textContent)).toEqual(["Concepto"])
    expect(container.querySelectorAll("ul").length).toBe(3)
    expect(container.textContent).toContain("sin lista antes")
  })

  it("con citas, cambia cada [n] que tiene fuente por lo que devuelve la opción y deja igual los demás", () => {
    const options: ChatMarkdownOptions = { citation: (n) => (n === 2 ? <button type="button">{n}</button> : null) }
    const container = view("Límites laterales [2] y continuidad [7].\n- Derivadas [2]", options)

    expect([...container.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["2", "2"])
    expect(container.textContent).toContain("continuidad [7].")
    expect(container.textContent).not.toContain("[2]")
  })
})
