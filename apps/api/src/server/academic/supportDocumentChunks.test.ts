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

  it("una referencia a un artículo dentro de un párrafo no lo corta ni le cambia la sección", () => {
    expect(chunksOf(["# Plazos\n\nLos plazos son según el\nart. 7 de la ley vigente y otros.\n\nArtículo 350 de la Constitución dispone otra cosa."])).toEqual([
      { page: 1, position: 1, section: "Plazos", text: "Plazos\n\nLos plazos son según el\nart. 7 de la ley vigente y otros.\n\nArtículo 350 de la Constitución dispone otra cosa." },
    ])
  })

  it("los artículos de un anexo, que empiezan de nuevo, cuelgan del anexo y no del último capítulo", () => {
    const chunks = chunksOf(["# Título I General\n\n# Capítulo I Objeto\n\nArt. 1. Uno.\n\n# Capítulo II Notas\n\nArt. 2. Dos.\n\n# Anexos\n\nArt. 1. Formatos."])
    expect(chunks.map((chunk) => chunk.section)).toEqual(["Título I General › Capítulo I Objeto › Art. 1. Uno", "Título I General › Capítulo II Notas › Art. 2. Dos", "Anexos › Art. 1. Formatos"])
  })

  it("un membrete repetido en las páginas se guarda una sola vez, con lo que diga", () => {
    const pages = Array.from({ length: 4 }, (_, index) => `Vigente desde marzo de 2026\n\nContenido propio de la hoja ${"abcd"[index]}\n\nPágina ${index + 1} de 4`)
    const text = chunksOf(pages).map((chunk) => chunk.text)

    expect(text[0]).toContain("Vigente desde marzo de 2026")
    expect(text.join(" ").match(/Vigente/g)).toHaveLength(1)
    expect(text.join(" ").match(/Página/g)).toHaveLength(1)
    expect(text).toHaveLength(4)
  })

  it("no daña correos, enlaces ni fórmulas", () => {
    expect(chunksOf(["Ver [reglamento](https://x.ec/a__b) o a\\_\\_b@ueb.edu.ec y a\\*b, __fuerte__ y 3 &lt; 5"])[0].text).toBe("Ver [reglamento](https://x.ec/a__b) o a__b@ueb.edu.ec y a*b, fuerte y 3 < 5")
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
    expect(chunksOf(Array.from({ length: MAX_CHUNKS + 5 }, (_, index) => `Contenido ${index}`))).toHaveLength(MAX_CHUNKS)
  })
})

describe("las tablas de un documento de apoyo", () => {
  it("se guardan en HTML, con su encabezado y sus celdas vacías en su sitio", () => {
    expect(chunksOf(["| Escala | Valor | Resultado |\n|---|---|---|\n| D |  | Recuperación |"])[0].text).toBe(
      "<table><tr><th>Escala</th><th>Valor</th><th>Resultado</th></tr>\n<tr><td>D</td><td></td><td>Recuperación</td></tr></table>",
    )
  })

  it("conservan las celdas combinadas a lo ancho", () => {
    const html = '<table>\n<tr>\n<th colspan="2">Horas</th>\n</tr>\n<tr>\n<td rowspan="2">ACD</td>\n<td>48</td>\n</tr>\n</table>'
    expect(chunksOf([html])[0].text).toBe('<table><tr><th colspan="2">Horas</th></tr>\n<tr><td>ACD</td><td>48</td></tr></table>')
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
      "##### UEB FACULTAD\n\n| Habilidad | Nivel 1 | Nivel 2 |\n|---|---|---|\n| Autocontrol | Pierde el control | Se controla |",
      "##### UEB FACULTAD\n\n|  | con ayuda | a veces |\n|---|---|---|\n| Liderazgo | Evita decidir | Guía al grupo |",
      "##### UEB FACULTAD\n\n<table>\n<tr>\n<td>Equipo</td>\n<td>No participa</td>\n<td>Colabora</td>\n</tr>\n</table>",
    ]
    const header = "<tr><th>Habilidad</th><th>Nivel 1</th><th>Nivel 2</th></tr>"

    const chunks = chunksOf(pages)

    expect(chunks.map((chunk) => chunk.page)).toEqual([1, 2, 3])
    for (const chunk of chunks) expect(chunk.text).toContain(header)
    expect(chunks[1].text).toContain("<td></td><td>con ayuda</td><td>a veces</td>")
    expect(chunks[2].text).toContain("<td>Equipo</td>")
  })

  it("repiten en cada fila el valor de una celda combinada a lo alto, también al partirse la tabla", () => {
    const rows = Array.from({ length: 40 }, (_, index) => `<tr>${index === 0 ? '<td rowspan="40">Unidad 1</td>' : ""}<td>Tema ${index} ${"largo ".repeat(12)}</td><td>${index}</td></tr>`)
    const chunks = chunksOf([`<table>\n<tr><th>Unidad</th><th>Tema</th><th>Horas</th></tr>\n${rows.join("\n")}\n</table>`])

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) {
      expect(chunk.text).not.toContain("rowspan")
      for (const [row] of chunk.text.matchAll(/<tr><td>.*?<\/tr>/g)) expect(row).toMatch(/^<tr><td>Unidad 1<\/td><td>Tema \d+/)
    }
  })

  it("una fila larguísima se guarda como texto, con el nombre de cada columna", () => {
    const chunks = chunksOf([`| Materia | Contenido |\n|---|---|\n| Redes | ${"Capa de enlace y direccionamiento. ".repeat(120)}|`])

    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks[0].text).toMatch(/^Materia: Redes\nContenido: Capa de enlace/)
    for (const chunk of chunks) expect([...chunk.text].length).toBeLessThanOrEqual(CHUNK_CHARACTERS)
  })

  it("una tabla con una sola fila no se pierde", () => {
    expect(chunksOf(["Aviso\n\n| Nota importante | La asistencia mínima es 70 % |\n|---|---|"])[0].text).toContain("<tr><td>Nota importante</td><td>La asistencia mínima es 70 %</td></tr>")
  })

  it("una tabla bajo un título nuevo nunca toma el encabezado de la página anterior", () => {
    const chunks = chunksOf(["| Libro | Autor |\n|---|---|\n| Redes | Tanenbaum |", "# Presupuesto\n\n| Rubro | Año 2026 |\n|---|---|\n| Equipos | 300 |"])
    expect(chunks[1].text).toContain("<th>Rubro</th><th>Año 2026</th>")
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
