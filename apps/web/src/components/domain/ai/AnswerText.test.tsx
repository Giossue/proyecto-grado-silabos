import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { AnswerText } from "@/components/domain/ai/AnswerText"

const view = (text: string, citation?: (n: number) => ReactNode) => render(<AnswerText text={text} citation={citation} />).container
const textsOf = (container: ParentNode, selector: string): Array<string | undefined> => [...container.querySelectorAll(selector)].map((item) => item.textContent?.replace(/\s+/g, " ").trim())

describe("el texto de una respuesta del asistente", () => {
  it("dibuja párrafos, negritas, listas y títulos, sin interpretar HTML", () => {
    const container = view("Intro uno\nsigue\n\n**Unidad 1**\n- Tema uno\n- Tema dos\n\n1. Primero\n2. Segundo\n\n## Cierre\n\n<script>alert(1)</script>")

    expect(textsOf(container, "p")).toEqual(["Intro uno sigue", "Unidad 1", "Cierre"])
    expect(textsOf(container, "strong")).toEqual(["Unidad 1"])
    expect(textsOf(container, "ul > li")).toEqual(["Tema uno", "Tema dos"])
    expect(textsOf(container, "ol > li")).toEqual(["Primero", "Segundo"])
    expect(container.querySelector("h2, script")).toBeNull()
    expect(container.textContent).toContain("<script>alert(1)</script>")
  })

  it("la lista numerada deja margen para números de dos cifras, que si no se cortan por la izquierda", () => {
    const container = view(Array.from({ length: 12 }, (_, index) => `${index + 1}. Sección ${index + 1}`).join("\n"))

    expect(container.querySelectorAll("ol > li")).toHaveLength(12)
    expect(container.querySelector("ol")!.classList).toContain("pl-8")
  })

  it("dibuja una tabla con sus encabezados, sus negritas y sus citas", () => {
    const container = view("Este reparto suma las horas.\n\n| Unidad | Docencia |\n|---|---:|\n| 1. Límites [1] | 14 |\n| **Total** | **48** |", (n) => <button type="button">{n}</button>)

    const table = container.querySelector("table")!
    expect(textsOf(table, "thead th")).toEqual(["Unidad", "Docencia"])
    expect([...table.querySelectorAll("tbody tr")].map((row) => textsOf(row, "td"))).toEqual([["1. Límites 1", "14"], ["Total", "48"]])
    expect(textsOf(table, "strong")).toEqual(["Total", "48"])
    expect(table.querySelectorAll("button")).toHaveLength(1)
    expect((table.querySelectorAll("td")[1] as HTMLElement).style.textAlign).toBe("right")
    expect(container.textContent).not.toContain("|")
  })

  it("pone una lista dentro de otra cuando la línea va sangrada, también bajo un tema numerado", () => {
    const container = view("- **Límite**\n  - Laterales\n  - Indeterminaciones\n- **Continuidad**\n    1. Concepto\n\n1. **Derivada**\n  - Reglas\n  - Aplicaciones\n2. **Integral**")

    const [topics, numbered] = [...container.querySelector("div")!.children] as HTMLElement[]
    expect(topics!.children).toHaveLength(2)
    expect(textsOf(topics!, ":scope > li > ul > li")).toEqual(["Laterales", "Indeterminaciones"])
    expect(textsOf(topics!, ":scope > li > ol > li")).toEqual(["Concepto"])
    expect(textsOf(numbered!, ":scope > li > strong")).toEqual(["Derivada", "Integral"])
    expect(textsOf(numbered!, ":scope > li > ul > li")).toEqual(["Reglas", "Aplicaciones"])
  })

  it("reconoce la viñeta «•» que a veces escribe la IA", () => {
    expect(textsOf(view("Temas:\n\n• Redes\n• Protocolos"), "ul > li")).toEqual(["Redes", "Protocolos"])
  })

  it("separa lo que va pegado debajo de una lista o de una tabla, para que no quede dentro", () => {
    const list = view("1. Analizar redes\n2. Diseñar redes\n**Resultados**\n\n1. Explica una red")
    expect(textsOf(list, "li")).toEqual(["Analizar redes", "Diseñar redes", "Explica una red"])
    expect(textsOf(list, "p")).toContain("Resultados")

    const table = view("| Unidad | Horas |\n|---|---|\n| Límites | 40 |\nSuman 40 horas.")
    expect(textsOf(table, "td")).toEqual(["Límites", "40"])
    expect(textsOf(table, "p")).toEqual(["Suman 40 horas."])
  })

  it("una respuesta que repite miles de marcas seguidas se dibuja igual, sin tumbar la pantalla", () => {
    for (const mark of [">", "> ", "- ", "1. "]) expect(view(`${mark.repeat(Math.floor(11_000 / mark.length))}Fin`).textContent).toContain("Fin")
  })

  it("pinta *texto* en cursiva, sin confundirlo con la negrita, una viñeta o un asterisco suelto", () => {
    const container = view("Límites *(scielo.org)* y **Derivadas**\n\n* Tema con *nota*.\n\n2 * 3 * 4 y un * solo")

    expect(textsOf(container, "em")).toEqual(["(scielo.org)", "nota"])
    expect(textsOf(container, "strong")).toEqual(["Derivadas"])
    expect(textsOf(container, "ul li")).toEqual(["Tema con nota."])
    expect(container.textContent).toContain("2 * 3 * 4 y un * solo")
  })

  it("deja como texto los asteriscos pegados a números o signos, y no parte una negrita que los lleva dentro", () => {
    for (const text of ["2*3*4", "Campos marcados con (*) y el título (*) también", "*.pdf,*.docx", "Cerca de ~5 y ~6"]) {
      const container = view(text)
      expect(container.querySelector("em, del")).toBeNull()
      expect(container.textContent).toBe(text)
    }
    expect(textsOf(view("**a*b**"), "strong")).toEqual(["a*b"])
  })

  it("cambia cada [n] que tiene fuente por su número y deja igual los demás y los que van en un código", () => {
    const container = view("Límites laterales [2] y continuidad [7].\n\n- Derivadas [2]\n- `lista[2]`", (n) => (n === 2 ? <button type="button">{n}</button> : null))

    expect(textsOf(container, "button")).toEqual(["2", "2"])
    expect(container.textContent).toContain("continuidad [7].")
    expect(textsOf(container, "code")).toEqual(["lista[2]"])
    expect(view("Vea [1].").textContent).toBe("Vea [1].")
  })

  it("no enlaza ni carga nada de afuera: las direcciones quedan como texto y las imágenes, con su descripción", () => {
    const container = view("Vea [la guía](https://ejemplo.org/a), https://otra.org/b y ![un gráfico](https://espia.org/x.png?dato=1). [Mal](javascript:alert(1))")

    expect(container.querySelector("a, img")).toBeNull()
    expect(container.textContent).toBe("Vea la guía (https://ejemplo.org/a), https://otra.org/b y un gráfico. Mal")
  })

  it("al volver a dibujar la conversación conserva el botón de la cita, para no quitarle el foco", () => {
    const shown = vi.fn()
    const chat = (label: string) => <AnswerText text="Límites [1]" citation={(n) => <button type="button" title={label} onClick={shown}>{n}</button>} />
    const { container, rerender } = render(chat("antes"))
    const button = container.querySelector("button")!
    button.focus()
    rerender(chat("después"))

    expect(container.querySelector("button")).toBe(button)
    expect(button.title).toBe("después")
    expect(document.activeElement).toBe(button)
  })
})
