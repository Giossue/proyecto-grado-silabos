import { describe, expect, it } from "vitest"
import { codeHelp, lintMessage, partSchema, sameJson, syntaxProblem, type JsonSchema } from "@/lib/templateCode"

const schema: JsonSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Plantilla del sílabo",
  properties: { secciones: { type: "array", items: { $ref: "#/$defs/section" } } },
  $defs: {
    key: { type: "string", pattern: "^[a-z][a-z0-9_]*$" },
    section: {
      type: "object",
      description: "Una sección del sílabo.",
      allOf: [{ anyOf: [{ required: ["clave"] }] }],
      properties: {
        clave: { $ref: "#/$defs/key", description: "Nombre interno de la sección." },
        orientacion: { enum: ["vertical", "horizontal"], description: "Hoja vertical u horizontal." },
        campos: { type: "array", items: { $ref: "#/$defs/field" } },
      },
    },
    field: { type: "object", properties: { quien_llena: { enum: ["carrera", "institucional"], description: "Quién lo llena." } } },
    shortBlock: { type: "object", properties: { titulo: { type: "string", description: "Nombre de la tabla." }, campos: { $ref: "#/$defs/shortFields" } } },
    shortFields: { type: "object", additionalProperties: { anyOf: [{ $ref: "#/$defs/shortList" }] } },
    shortList: { type: "object", properties: { minimo: { type: "integer", description: "Filas mínimas." } } },
  },
}

describe("templateCode", () => {
  it("arma el esquema de una sección, de una tabla o de la plantilla entera", () => {
    expect(partSchema(schema, "section")).toEqual({ $schema: schema.$schema, title: schema.title, $defs: schema.$defs, $ref: "#/$defs/section" })
    expect(partSchema(schema, "table").$ref).toBe("#/$defs/shortBlock")
    expect(partSchema(schema, "template")).toBe(schema)
  })

  it("explica cada clave con su descripción, también junto a una referencia", () => {
    const section = partSchema(schema, "section")
    expect(codeHelp(section, "/clave")).toEqual({ description: "Nombre interno de la sección.", type: "texto" })
    expect(codeHelp(section, "/campos/0/quien_llena")).toEqual({ description: "Quién lo llena.", type: 'Uno de: "carrera", "institucional"' })
    expect(codeHelp(section, "")).toEqual({ description: "Una sección del sílabo.", type: "objeto" })
    expect(codeHelp(schema, "/secciones/2/orientacion")?.description).toBe("Hoja vertical u horizontal.")
    expect(codeHelp(partSchema(schema, "table"), "/campos/unidades/minimo")).toEqual({ description: "Filas mínimas.", type: "número entero" })
    expect(codeHelp(section, "/no_existe")).toBeNull()
  })

  it("dice cada error del esquema en español", () => {
    expect(lintMessage({ code: "no-additional-properties-error", data: { property: "extra" } })).toBe("La clave «extra» no va aquí. Revise el nombre o quítela.")
    expect(lintMessage({ code: "required-property-error", data: { key: "titulo" } })).toBe("Falta la clave «titulo».")
    expect(lintMessage({ code: "enum-error", data: { values: ["vertical", "horizontal"] } })).toBe('Use uno de estos valores: "vertical", "horizontal".')
    expect(lintMessage({ code: "type-error", data: { expected: ["string", "null"] } })).toBe("Debe ser texto o null.")
    expect(lintMessage({ code: "max-length-error", data: { maxLength: 180 } })).toBe("Es demasiado largo: hasta 180 caracteres.")
    expect(lintMessage({ code: "any-of-error", message: "Value does not match any schema" })).toBe("No tiene una forma válida. Revise sus claves y valores con la ayuda del cursor.")
    expect(lintMessage({ code: "something-new" })).toBe("El valor no es válido.")
  })

  it("ubica el error de sintaxis y compara JSON sin mirar espacios", () => {
    expect(syntaxProblem('{"a": 1}')).toBeNull()
    const problem = syntaxProblem('{"a": }')
    expect(problem?.message).toBe("El JSON no es válido aquí: revise comas, comillas, llaves y corchetes.")
    expect(problem?.from).toBeGreaterThanOrEqual(5)
    expect(problem?.from).toBeLessThanOrEqual(7)
    expect(syntaxProblem("  ")).toEqual({ from: 0, message: "Escriba el bloque en JSON." })
    expect(sameJson('{"a": [1, 2]}', '{\n  "a": [1,2]\n}')).toBe(true)
    expect(sameJson('{"a": 1}', '{"a": 2}')).toBe(false)
    expect(sameJson("{", "{")).toBe(false)
  })
})
