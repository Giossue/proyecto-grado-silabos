// @vitest-environment node
import { describe, expect, it } from "vitest"
import { chunksOf, CHUNK_CHARACTERS, MAX_CHUNKS, plainText } from "./supportDocumentChunks"

const plainLength = (text: string) => [...plainText(text)].length

describe("cortar un documento de apoyo por su estructura", () => {
  it("guarda la página de cada trozo, limpia los espacios y se salta las páginas vacías", () => {
    expect(chunksOf(["  Unidad   1\r\n\r\n\r\nSistemas  lineales ", "   \n ", "Bibliografía básica"])).toEqual([
      { page: 1, position: 1, section: "", text: "Unidad 1\n\nSistemas lineales" },
      { page: 3, position: 2, section: "", text: "Bibliografía básica" },
    ])
  })

  it("abre un trozo por título y guarda la ruta de títulos como sección", () => {
    const chunks = chunksOf(["# Docencia\n\n## Objetivos\n\nFormar profesionales.\n\n## Requisitos\n\nTítulo de bachiller.\n\n# Vinculación\n\nServicio comunitario."])

    expect(chunks.map(({ section, text }) => [section, text])).toEqual([
      ["Docencia › Objetivos", "Docencia\n\nObjetivos\n\nFormar profesionales."],
      ["Docencia › Requisitos", "Requisitos\n\nTítulo de bachiller."],
      ["Vinculación", "Vinculación\n\nServicio comunitario."],
    ])
  })

  it("corta un reglamento por artículos e incisos, y cada artículo cuelga de su capítulo aunque haya otros títulos en medio", () => {
    const chunks = chunksOf([
      "# CAPÍTULO III EVALUACIÓN\n\n**Art. 11. Elementos.** - Los elementos son:\n\n# Evaluación Parcial II\n\nVale 10 puntos.\n\n**f) Asistencias** Mínimo el 70 %.\n\n**Art. 21. Del arrastre. -** Una asignatura no aprobada.",
    ])

    expect(chunks.map((chunk) => chunk.section)).toEqual([
      "CAPÍTULO III EVALUACIÓN › Art. 11. Elementos",
      "Evaluación Parcial II",
      "Evaluación Parcial II › f) Asistencias",
      "CAPÍTULO III EVALUACIÓN › Art. 21. Del arrastre",
    ])
    expect(chunks[2].text).toBe("f) Asistencias Mínimo el 70 %.")
  })

  it("lleva la sección a la página siguiente y no deja un título suelto en un trozo", () => {
    const chunks = chunksOf(["Portada\n\n# Metodología", "Aprendizaje basado en problemas."])

    expect(chunks).toEqual([
      { page: 1, position: 1, section: "", text: "Portada" },
      { page: 2, position: 2, section: "Metodología", text: "Metodología\n\nAprendizaje basado en problemas." },
    ])
  })

  it("quita imágenes, negritas, subrayados y viñetas ilegibles", () => {
    expect(chunksOf(["![](img_p1_1.png)\n\n**Uno** y <u>dos</u>\n\n tres"])[0].text).toBe("Uno y dos\n\n• tres")
  })

  it("ningún trozo de texto pasa del límite y no se pierde ninguna palabra", () => {
    const page = Array.from({ length: 200 }, (_, index) => `La evaluación ${index} se hace con rúbricas. `).join("")
    const chunks = chunksOf([page])

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect([...chunk.text].length).toBeLessThanOrEqual(CHUNK_CHARACTERS)
    expect(chunks.map((chunk) => chunk.text).join(" ").replace(/\s+/g, " ")).toBe(page.trim())
    expect(chunksOf(["x".repeat(CHUNK_CHARACTERS * 2 + 10)]).map((chunk) => chunk.text.length)).toEqual([CHUNK_CHARACTERS, CHUNK_CHARACTERS, 10])
  })

  it("no guarda más trozos que el máximo", () => {
    expect(chunksOf(Array.from({ length: MAX_CHUNKS + 5 }, (_, index) => `Página ${index}`))).toHaveLength(MAX_CHUNKS)
  })
})

describe("las tablas de un documento de apoyo", () => {
  it("se guardan en HTML, con su encabezado y sus celdas vacías en su sitio", () => {
    expect(chunksOf(["| Escala | Valor | Resultado |\n|---|---|---|\n| D |  | Recuperación |"])[0].text).toBe(
      "<table><tr><th>Escala</th><th>Valor</th><th>Resultado</th></tr>\n<tr><td>D</td><td></td><td>Recuperación</td></tr></table>",
    )
  })

  it("conservan las celdas combinadas", () => {
    const html = '<table>\n<tr>\n<th colspan="2">Horas</th>\n</tr>\n<tr>\n<td rowspan="2">ACD</td>\n<td>48</td>\n</tr>\n</table>'
    expect(chunksOf([html])[0].text).toBe('<table><tr><th colspan="2">Horas</th></tr>\n<tr><td rowspan="2">ACD</td><td>48</td></tr></table>')
  })

  it("al partirse nunca cortan una fila y repiten el encabezado", () => {
    const rows = Array.from({ length: 60 }, (_, index) => `| Asignatura ${index} | ${"detalle ".repeat(10)}|`)
    const chunks = chunksOf([["| Asignatura | Contenido |", "|---|---|", ...rows].join("\n")])

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) {
      expect(chunk.text.startsWith("<table><tr><th>Asignatura</th><th>Contenido</th></tr>\n<tr><td>Asignatura ")).toBe(true)
      expect(chunk.text.endsWith("</td></tr></table>")).toBe(true)
      expect(plainLength(chunk.text)).toBeLessThanOrEqual(CHUNK_CHARACTERS + 40)
    }
    expect(chunks.flatMap((chunk) => [...chunk.text.matchAll(/<td>Asignatura \d+<\/td>/g)])).toHaveLength(60)
  })

  it("cuando siguen en otra página llevan el encabezado de la anterior, aunque la página repita su membrete", () => {
    const pages = [
      "| Habilidad | Nivel 1 | Nivel 2 |\n|---|---|---|\n| Autocontrol | Pierde el control | Se controla |",
      "##### UEB FACULTAD\n\n|  | con ayuda | a veces |\n|---|---|---|\n| Liderazgo | Evita decidir | Guía al grupo |",
      "<table>\n<tr>\n<td>Equipo</td>\n<td>No participa</td>\n<td>Colabora</td>\n</tr>\n</table>",
    ]
    const header = "<tr><th>Habilidad</th><th>Nivel 1</th><th>Nivel 2</th></tr>"

    const chunks = chunksOf(pages)

    expect(chunks.map((chunk) => chunk.page)).toEqual([1, 2, 3])
    for (const chunk of chunks) expect(chunk.text).toContain(header)
    expect(chunks[1].text).toContain("<td></td><td>con ayuda</td><td>a veces</td>")
    expect(chunks[2].text).toContain("<td>Equipo</td>")
  })

  it("una tabla nueva en la página siguiente conserva su propio encabezado", () => {
    const chunks = chunksOf(["| Indicador | Puntaje |\n|---|---|\n| Autónomo | 3 |", "| Libro | Autor |\n|---|---|\n| Redes | Tanenbaum |"])
    expect(chunks[1].text).toContain("<th>Libro</th><th>Autor</th>")
    expect(chunks[1].text).not.toContain("Indicador")
  })

  it("se leen como texto sin etiquetas para calcular su vector", () => {
    expect(plainText('Notas\n\n<table><tr><th colspan="2">Horas</th></tr>\n<tr><td>ACD</td><td>48</td></tr></table>')).toBe("Notas\nHoras\nACD 48")
  })
})
