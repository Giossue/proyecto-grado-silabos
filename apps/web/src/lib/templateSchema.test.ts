import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { holds } from "@silabos/shared/lib/blocks/condition"
import { Scope } from "@silabos/shared/lib/blocks/scope"
import type { JsonSchema } from "@/lib/templateCode"
import {
  blockProperties,
  conditionFor,
  conditionTargets,
  conditionTest,
  controlPaths,
  dataTypes,
  fieldProperties,
  newKey,
  placeErrors,
  readCondition,
  retyped,
  shownProperties,
  withProperty,
  writtenCondition,
  type JsonObject,
  type SchemaProperty,
} from "@/lib/templateSchema"

const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { tablas: Record<string, JsonObject> }
const TABLES = Object.keys(official.tablas)

const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value)

function rewrittenFields(fields: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
    const properties = fieldProperties(schema, field)
    expect(properties, `el dato «${key}» se abre con controles`).not.toBeNull()
    return [key, rewritten(properties!, field as JsonObject)]
  }))
}

function rewritten(properties: SchemaProperty[], value: JsonObject): JsonObject {
  let next = value
  for (const property of shownProperties(properties, value)) {
    const current = value[property.name]
    if (property.control.kind === "fields") next = withProperty(next, property.name, current === undefined ? undefined : rewrittenFields(current as JsonObject))
    else if (property.control.kind === "options") next = withProperty(next, property.name, current === undefined ? undefined : Object.fromEntries(Object.entries(current as JsonObject)))
    else next = withProperty(next, property.name, current)
  }
  return next
}

describe("templateSchema: controles generados desde plantilla.schema.json", () => {
  it("toma los tipos de dato del catálogo del esquema", () => {
    expect(dataTypes(schema).map((type) => type.value)).toEqual(["texto", "texto largo", "número", "horas", "sí/no", "opciones", "grupo", "lista"])
  })

  it("da a cada propiedad un control según su tipo en el esquema y la descripción como ayuda", () => {
    const list = fieldProperties(schema, official.tablas.unidades!.campos && (official.tablas.unidades!.campos as JsonObject).unidades)!
    const byName = Object.fromEntries(list.map((property) => [property.name, property]))
    expect(byName.minimo!.control).toEqual({ kind: "number", integer: true })
    expect(byName.minimo!.description).toBe("Filas mínimas.")
    expect(byName.campos!.control.kind).toBe("fields")
    expect(byName.visible_si!.control.kind).toBe("condition")
    expect(byName.elemento!.control.kind).toBe("field")
    expect(byName).not.toHaveProperty("tipo")

    const number = Object.fromEntries(fieldProperties(schema, { tipo: "número" })!.map((property) => [property.name, property.control.kind]))
    expect(number).toMatchObject({ titulo: "text", maximo: "number", decimales: "number", numerar: "boolean" })
    const choice = Object.fromEntries(fieldProperties(schema, { tipo: "opciones", opciones: { a: "A" } })!.map((property) => [property.name, property.control.kind]))
    expect(choice.opciones).toBe("options")
    expect(fieldProperties(schema, { tipo: "texto" })!.find((property) => property.name === "min_caracteres")!.control).toEqual({ kind: "choice", values: [0, 1] })
    expect(fieldProperties(schema, "texto")).toBeNull()
    expect(fieldProperties(schema, { tipo: "nada" })).toBeNull()
  })

  it("cada propiedad que el esquema define para un tipo de dato tiene su control", () => {
    const defs = schema.$defs as Record<string, JsonSchema>
    for (const type of dataTypes(schema)) {
      const branch = Object.values(defs).find((item) => {
        const own = (item.properties as Record<string, JsonSchema> | undefined)?.tipo
        return own !== undefined && (own.const === type.value || (Array.isArray(own.enum) && own.enum.includes(type.value)))
      })!
      const names = Object.keys(branch.properties as JsonSchema).filter((name) => name !== "tipo")
      expect(fieldProperties(schema, { tipo: type.value })!.map((property) => property.name), type.value).toEqual(names)
    }
  })

  it("las reglas de la tabla se marcan desde el catálogo del esquema", () => {
    const rules = blockProperties(schema).find((property) => property.name === "reglas")!
    expect(rules.control).toEqual({ kind: "rules", catalog: ["semanas_maximas", "unidades_sin_nombre", "unidades_sin_semanas", "semanas_unidades_incompletas", "horas_unidades_no_coinciden", "libros_sin_titulo"] })
    expect(blockProperties(schema).find((property) => property.name === "diseño")!.control.kind).toBe("code")
  })

  it("una propiedad nueva del formato aparece sola; una de forma desconocida se edita en «Código» solo si tiene valor", () => {
    const extended = structuredClone(schema)
    const text = (extended.$defs as Record<string, JsonSchema>).datoTexto!
    ;(text.properties as Record<string, unknown>).ancho = { type: "integer", description: "Ancho de la columna." }
    ;(text.properties as Record<string, unknown>).formato = { type: "object", properties: { negrita: { type: "boolean" } }, description: "Formato del texto." }
    const properties = fieldProperties(extended, { tipo: "texto" })!
    expect(properties.find((property) => property.name === "ancho")).toMatchObject({ control: { kind: "number", integer: true }, description: "Ancho de la columna." })
    expect(properties.find((property) => property.name === "formato")!.control.kind).toBe("code")
    expect(shownProperties(properties, { tipo: "texto" }).map((property) => property.name)).not.toContain("formato")
    expect(shownProperties(properties, { tipo: "texto", formato: { negrita: true } }).map((property) => property.name)).toContain("formato")
  })

  it("cambiar el tipo conserva lo que el tipo nuevo admite y agrega lo que exige", () => {
    expect(retyped(schema, { tipo: "texto", titulo: "Nivel", max_caracteres: 200 }, "opciones")).toEqual({ tipo: "opciones", titulo: "Nivel", opciones: { opcion_1: "Opción 1" } })
    expect(retyped(schema, { tipo: "número", titulo: "Semana", numerar: true }, "horas")).toEqual({ tipo: "horas", titulo: "Semana", numerar: true })
    expect(retyped(schema, { tipo: "texto", titulo: "Fila" }, "lista")).toEqual({ tipo: "lista", titulo: "Fila", campos: { dato_1: { tipo: "texto", titulo: "Dato 1" } } })
  })

  it("cambia una propiedad sin mover las demás y la quita al dejarla vacía", () => {
    const value = { tipo: "lista", titulo: "unidad", minimo: 1, maximo: 8 }
    expect(Object.keys(withProperty(value, "titulo", "tema"))).toEqual(["tipo", "titulo", "minimo", "maximo"])
    expect(withProperty(value, "minimo", undefined)).toEqual({ tipo: "lista", titulo: "unidad", maximo: 8 })
    expect(Object.keys(withProperty(value, "inicial", 2))).toEqual(["tipo", "titulo", "minimo", "maximo", "inicial"])
    expect(newKey(["opcion_1", "opcion_2"], "opcion")).toBe("opcion_3")
  })

  it.each(TABLES)("ida y vuelta sin cambios: «%s» se abre entera y, reescrita con sus controles, da el mismo JSON", (kind) => {
    const code = official.tablas[kind]!
    const again = rewritten(blockProperties(schema), code)
    expect(JSON.stringify(again)).toBe(JSON.stringify(code))
    expect(controlPaths(schema, code).has("titulo")).toBe(true)
  })

  it("lee y escribe «Mostrar solo si» con la forma de siempre, sin cambiar el orden de sus claves", () => {
    for (const raw of [{ campo: "answer", es_igual_a: "si" }, { propiedad: "nota", esta_vacio: false }, { elemento: "objetivo", esta_vacio: false }, { variable: "horas_practicas", es_cero: true }, { campo: "n", es_igual_a: 3 }, { campo: "n", es_igual_a: null }]) {
      const condition = readCondition(raw)
      expect(condition, JSON.stringify(raw)).not.toBeNull()
      expect(JSON.stringify(writtenCondition(condition!))).toBe(JSON.stringify(raw))
    }
    expect(readCondition({ campo: "answer", es_igual_a: "si" })).toEqual({ value: "answer", equals: "si" })
    for (const raw of [{ campo: "a" }, { campo: "a", es_igual_a: "si", esta_vacio: true }, { campo: 1, esta_vacio: true }, { campo: "a", esta_vacio: "no" }, { campo: "a", es_igual_a: {} }, "a", null]) expect(readCondition(raw), JSON.stringify(raw)).toBeNull()
    expect(conditionTest({ value: "a", equals: "x" })).toBe("es")
    expect(conditionTest({ value: "a", empty: true })).toBe("vacio")
    expect(conditionTest({ value: "a", empty: false })).toBe("lleno")
    expect(conditionTest({ value: "a", zero: true })).toBe("cero")
    expect(conditionTest({ value: "a", zero: false })).toBe("no_cero")
  })

  it("ofrece solo los datos que la condición ve: los de la misma tabla, los de sus grupos y los textos de la tabla", () => {
    const siblings: JsonObject = {
      answer: { tipo: "sí/no", titulo: "Estudiantes con discapacidad" },
      type: { tipo: "texto", titulo: "Tipo de discapacidad" },
      level: { tipo: "opciones", opciones: { alta: "Alta", baja: "Baja" } },
      hours: { tipo: "horas", titulo: "Horas" },
      extra: { tipo: "grupo", titulo: "Extra", campos: { note: { tipo: "texto largo", titulo: "Nota" }, rows: { tipo: "lista", campos: { a: { tipo: "texto" } } } } },
      rows: { tipo: "lista", titulo: "Filas", elemento: { tipo: "texto" } },
      odd: "texto",
    }
    const targets = conditionTargets(siblings, "type", { lugar: { tipo: "texto", titulo: "Lugar" }, sede: "texto" })
    expect(targets.map((target) => [target.key, target.label, target.kind])).toEqual([
      ["value:answer", "Estudiantes con discapacidad", "choice"],
      ["value:level", "level", "choice"],
      ["value:hours", "Horas", "number"],
      ["value:extra.note", "Extra › Nota", "text"],
      ["value:odd", "odd", "text"],
      ["prop:lugar", "Lugar (texto fijo de la tabla)", "text"],
      ["prop:sede", "sede (texto fijo de la tabla)", "text"],
    ])
    expect(targets[0]!.options).toEqual([{ value: "si", label: "Sí" }, { value: "no", label: "No" }])
    expect(targets[1]!.options).toEqual([{ value: "alta", label: "Alta" }, { value: "baja", label: "Baja" }])

    const [answer, , hours, note] = targets
    expect(conditionFor(answer!, "es")).toEqual({ value: "answer", equals: "si" })
    expect(conditionFor(answer!, "es", "no")).toEqual({ value: "answer", equals: "no" })
    expect(conditionFor(answer!, "es", "otra")).toEqual({ value: "answer", equals: "si" })
    expect(conditionFor(note!, "es", "si")).toEqual({ value: "extra.note", equals: "si" })
    expect(conditionFor(note!, "lleno")).toEqual({ value: "extra.note", empty: false })
    expect(conditionFor(hours!, "no_cero")).toEqual({ value: "hours", zero: false })
    expect(conditionFor(targets[5]!, "vacio")).toEqual({ prop: "lugar", empty: true })

    const record = { answer: "si", level: "alta", hours: "2", extra: { note: "x" }, odd: "x" }
    for (const target of targets) {
      expect(holds(conditionFor(target, "lleno"), new Scope(record, { lugar: "x", sede: "x" }, {})), target.key).toBe(true)
      expect(holds(conditionFor(target, "lleno"), new Scope({}, {}, {})), target.key).toBe(false)
    }
  })

  it("el elemento de una lista tiene sus rutas de error como cualquier dato", () => {
    const paths = controlPaths(schema, official.tablas.objetivos_especificos!)
    expect(paths.has("campos.objetivos.elemento")).toBe(true)
    expect(paths.has("campos.objetivos.elemento.tipo")).toBe(true)
    expect(paths.has("campos.objetivos.elemento.ayuda")).toBe(true)
  })

  it("pone cada error del servidor junto a su control, con su ruta en español", () => {
    const code = official.tablas.unidades!
    const paths = controlPaths(schema, code)
    const placed = placeErrors(paths, {
      definition: [
        "tablas.unidades.campos.unidades.maximo: debe ser un número entero entre 9 y 100",
        "tablas.unidades.reglas.0.checks.0.filled: «libros.*.titulo» no existe en el valor del bloque",
        "tablas.unidades.campos.unidades.campos.nombre.otra: no va aquí",
        "otra cosa salió mal",
      ],
    }, "unidades")
    expect(placed.at["campos.unidades.maximo"]).toEqual(["tablas.unidades.campos.unidades.maximo: debe ser un número entero entre 9 y 100"])
    expect(placed.at["reglas.0"]).toEqual(["tablas.unidades.reglas.0.checks.0.filled: «libros.*.titulo» no existe en el valor del bloque"])
    expect(placed.at["campos.unidades.campos.nombre"]).toEqual(["tablas.unidades.campos.unidades.campos.nombre.otra: no va aquí"])
    expect(placed.rest).toEqual(["definition: otra cosa salió mal"])

    const choice = placeErrors(controlPaths(schema, official.tablas.contribucion_perfil!), { definition: ["tablas.contribucion_perfil.campos.filas.campos.nivel.opciones.1.title: escriba un texto de hasta 120 caracteres"] }, "contribucion_perfil")
    expect(Object.keys(choice.at)).toEqual(["campos.filas.campos.nivel.opciones.1"])
    expect(isObject(choice.at)).toBe(true)
    const layout = placeErrors(controlPaths(schema, official.tablas.contribucion_perfil!), { definition: ["tablas.contribucion_perfil.diseño: «baja» no es una opción de «nivel»"] }, "contribucion_perfil")
    expect(layout.at).toEqual({ diseño: ["tablas.contribucion_perfil.diseño: «baja» no es una opción de «nivel»"] })
  })
})
