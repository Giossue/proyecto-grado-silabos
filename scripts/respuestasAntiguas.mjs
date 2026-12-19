import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const RENAMED = { formacion_docente: "formacion", conducta_etica: "campo_3", correquisitos_asignatura: "correquisitos_materia", nombre_campus: "campus" }

const LEVELS = { alta: "celda_alta", media: "celda_media", baja: "celda_baja" }

const BOOK_CELLS = { autor: "celda_autor", titulo: "celda_titulo", anio: "celda_anio", ciudad: "celda_ciudad", editorial: "celda_editorial", isbn: "celda_isbn", codigo: "celda_codigo" }

const WEEK_CELLS = { contenidos: "celda_contenidos", acd: "celda_acd", ape: "celda_ape", aa: "celda_aa", evaluacion: "celda_evaluacion" }

const WEEK_HOURS = { acd_h: "celda_horas_acd", ape_h: "celda_horas_ape", aa_h: "celda_horas_aa" }

const text = (value) => (typeof value === "string" ? value.trim() : "")

const filled = (entries) => Object.fromEntries(entries.filter(([, value]) => value !== "" && value !== null && value !== undefined))

const blockOf = (doc) => (doc?.content ?? []).find((node) => node?.type === "documentBlock")?.attrs ?? null

const plainText = (node) => (node?.type === "text" ? (node.text ?? "") : (node?.content ?? []).map(plainText).join(node?.type === "doc" ? "\n" : ""))

const hasText = (node) => plainText(node).trim() !== ""

const paragraphDoc = (value) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })

function richText(doc) {
  if (!hasText(doc)) return null
  const strip = (node) => {
    if (node === null || typeof node !== "object") return node
    const { attrs, content, ...rest } = node
    const kept = attrs && Object.keys(attrs).length > 0 && node.type !== "doc" ? { attrs } : {}
    return { ...rest, ...kept, ...(Array.isArray(content) ? { content: content.map(strip) } : {}) }
  }
  return strip(doc)
}

function choice(doc) {
  const response = (doc?.content ?? []).flatMap((node) => node?.content ?? []).find((node) => node?.type === "response")
  if (!response) return text(plainText(doc)) || null
  const { value, options = [] } = response.attrs ?? {}
  return options.find((option) => option.const === value)?.title ?? (text(value) || null)
}

const strings = (items) => (Array.isArray(items) ? items.map(text).filter((item) => item !== "") : [])

const hours = (value) => {
  const number = Number.parseInt(text(value), 10)
  return Number.isNaN(number) ? null : number
}

function books(block) {
  const rows = (block?.value?.libros ?? []).map((book) => filled(Object.entries(BOOK_CELLS).map(([from, to]) => [to, text(book[from])]))).filter((row) => Object.keys(row).length > 0)
  return rows.length > 0 ? { fila_libro: rows } : null
}

function profile(block) {
  const rows = (block?.value?.filas ?? [])
    .map((row) => filled([["celda_resultado", text(row.resultado)], ["celda_perfil", text(row.perfil)], [LEVELS[row.nivel], LEVELS[row.nivel] ? "x" : ""]]))
    .filter((row) => Object.keys(row).length > 0)
  return rows.length > 0 ? { fila_resultado: rows } : null
}

function units(block) {
  const rows = (block?.value?.unidades ?? []).map((unit) => {
    const weeks = (unit.semanas ?? [])
      .map((week) => filled([...Object.entries(WEEK_CELLS).map(([from, to]) => [to, text(week[from])]), ...Object.entries(WEEK_HOURS).map(([from, to]) => [to, hours(week[from])])]))
      .filter((week) => Object.keys(week).length > 0)
    return filled([["celda_nombre", text(unit.nombre)], ["celda_resultado", text(unit.resultado)], ["fila_semana", weeks.length > 0 ? weeks : null]])
  }).filter((unit) => Object.keys(unit).length > 0)
  return rows.length > 0 ? { tabla_unidad: rows } : null
}

function disability(block) {
  const found = block?.value?.disability ?? {}
  const answer = found.answer === "si" ? "Sí" : found.answer === "no" ? "No" : null
  return filled([
    ["estudiantes_discapacidad", answer],
    ["campo", text(found.type) ? paragraphDoc(text(found.type)) : null],
    ["campo_2", text(found.description) ? paragraphDoc(text(found.description)) : null],
  ])
}

function converted(key, doc) {
  const block = blockOf(doc)
  switch (key) {
    case "asignatura":
      return disability(block)
    case "objetivos_especificos":
    case "resultados_aprendizaje": {
      const list = strings(block?.value?.[key === "objetivos_especificos" ? "objetivos" : "resultados"])
      return list.length > 0 ? { [key]: list } : {}
    }
    case "bibliografia":
    case "bibliografia_complementaria":
      return filled([[key, books(block)]])
    case "contribucion_perfil":
      return filled([[key, profile(block)]])
    case "unidades":
      return filled([[key, units(block)]])
    case "nombre_campus":
      return filled([[RENAMED[key], choice(doc)]])
    case "correquisitos_asignatura":
      return filled([[RENAMED[key], text(plainText(doc)) || null]])
    default:
      return filled([[RENAMED[key] ?? key, richText(doc)]])
  }
}

export function newAnswers(answers) {
  return Object.assign({}, ...answers.map(({ clave_pregunta: key, valor }) => converted(key, valor)))
}

const quoted = (json) => {
  let tag = "r"
  while (json.includes(`$${tag}$`)) tag += "r"
  return `$${tag}$${json}$${tag}$`
}

export function updates(syllabi) {
  return syllabi
    .map(({ silabo_id: id, respuestas }) => `UPDATE public.silabos SET respuestas_silabo = ${quoted(JSON.stringify(newAnswers(respuestas)))}::jsonb || respuestas_silabo WHERE silabo_id = '${id}'::uuid;`)
    .join("\n")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const syllabi = JSON.parse(readFileSync(0, "utf8"))
  process.stdout.write(`BEGIN;\n${updates(syllabi)}\nCOMMIT;\n`)
}
