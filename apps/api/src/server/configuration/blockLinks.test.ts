// @vitest-environment node
import { describe, expect, it } from "vitest"
import { type PhpRecord } from "./phpValues"
import { defineTemplate } from "./templateDefinition"
import { DraftRequest, prepareDraft, toRuntime } from "./templateDraft"
import { notationNames } from "./templateNotation"
import { TemplateValidationError } from "./templateRuntime"
import { defineAnyBlock, notationBlock } from "./templateShortForm"

const bullets = (list: string, alias: string): PhpRecord[] => [
  {
    tipo: "repeticion",
    por: list,
    alias,
    contenido: [{ tipo: "lista_viñetas", visible_si: { elemento: alias, esta_vacio: false }, elementos: [{ elemento: alias }] }],
  },
]

function textList(extra: PhpRecord = {}): PhpRecord {
  return { tipo: "lista", titulo: "resultado", minimo: 1, maximo: 8, inicial: 1, ...extra, elemento: { tipo: "texto largo", ayuda: "Escribe el resultado." } }
}

function objectives(): PhpRecord {
  return { titulo: "Objetivos específicos", campos: { objetivos: { ...textList(), titulo: "objetivo" } }, diseño: bullets("objetivos", "objetivo") }
}

function results(link: unknown = "objetivos_especificos/objetivos"): PhpRecord {
  return { titulo: "Resultados de aprendizaje", campos: { resultados: textList({ misma_cantidad_que: link }) }, diseño: bullets("resultados", "resultado") }
}

function units(copy: unknown = "resultados_aprendizaje/resultados"): PhpRecord {
  return {
    titulo: "Unidades",
    campos: {
      unidades: {
        tipo: "lista",
        minimo: 1,
        maximo: 8,
        campos: { nombre: { tipo: "texto" }, resultado: { tipo: "texto largo", titulo: "Resultados de aprendizaje", copiar_de: copy } },
      },
    },
    diseño: [{ tipo: "tabla", filas: [{ repetir_por: "unidades", celdas: [{ campo: "nombre" }, { campo: "resultado" }] }] }],
  }
}

function errors(work: () => unknown): string[] {
  try {
    work()
  } catch (error) {
    if (error instanceof TemplateValidationError) return Object.values(error.errors).flat()
    throw error
  }
  return []
}

const define = (kind: string, raw: PhpRecord) => defineAnyBlock(kind, toRuntime(raw), [])
const block = (kind: string) => ({ type: "documentBlock", attrs: { kind, props: [], value: [] } })
const field = (key: string, kind: string | null) => ({ key, quien_llena: "carrera", content: { type: "doc", content: [kind === null ? { type: "paragraph" } : block(kind)] } })
const SECTIONS = [
  {
    key: "s",
    fields: [field("objetivos_especificos", "objetivos_especificos"), field("resultados_aprendizaje", "resultados_aprendizaje"), field("unidades", "unidades"), field("descripcion", null)],
  },
]

function template(blocks: PhpRecord, sections = SECTIONS): string[] {
  return errors(() => defineTemplate(toRuntime({ blocks }), sections))
}

describe("listas enlazadas en la notación de la plantilla", () => {
  it("lee «misma_cantidad_que» de una lista como sameCountAs y lo vuelve a escribir igual", () => {
    const defined = define("resultados_aprendizaje", results())
    expect((defined.value as PhpRecord).resultados).toEqual({
      type: "array",
      title: "resultado",
      minItems: 1,
      maxItems: 8,
      initial: 1,
      sameCountAs: "objetivos_especificos/objetivos",
      items: { type: "string", maxLength: 1000, multiline: true, help: "Escribe el resultado." },
    })
    const written = notationBlock(defined, notationNames([]))
    expect(((written.campos as PhpRecord).resultados as PhpRecord).misma_cantidad_que).toBe("objetivos_especificos/objetivos")
    expect(define("resultados_aprendizaje", JSON.parse(JSON.stringify(written)) as PhpRecord)).toEqual(defined)
  })

  it("lee «copiar_de» de un texto como copyFrom y lo vuelve a escribir igual", () => {
    const defined = define("unidades", units())
    const item = (((defined.value as PhpRecord).unidades as PhpRecord).items as PhpRecord).properties as PhpRecord
    expect(item.resultado).toEqual({ type: "string", title: "Resultados de aprendizaje", maxLength: 1000, multiline: true, copyFrom: "resultados_aprendizaje/resultados" })
    const written = notationBlock(defined, notationNames([]))
    const columns = ((written.campos as PhpRecord).unidades as PhpRecord).campos as PhpRecord
    expect((columns.resultado as PhpRecord).copiar_de).toBe("resultados_aprendizaje/resultados")
    expect(define("unidades", JSON.parse(JSON.stringify(written)) as PhpRecord)).toEqual(defined)
  })

  it("acepta «copiar_de» también en la forma corta anterior, con «filas» y «columnas»", () => {
    const layout = ["<table>", "<tr data-repeat='{\"value\":\"unidades\"}'><td><span data-slot='{\"value\":\"resultado\"}'></span></td></tr>", "</table>"]
    const older = { titulo: "Unidades", campos: { unidades: { filas: "1-8", columnas: { resultado: { tipo: "texto largo", error: "Muy largo.", copiar_de: "resultados_aprendizaje/resultados" } } } }, diseño: layout }
    const item = ((((define("unidades", older).value as PhpRecord).unidades as PhpRecord).items as PhpRecord).properties as PhpRecord).resultado
    expect(item).toEqual({ type: "string", errorMessage: "Muy largo.", maxLength: 1000, multiline: true, copyFrom: "resultados_aprendizaje/resultados" })
  })

  it("una lista y un texto sin estas claves se leen y se escriben como antes", () => {
    const defined = define("objetivos_especificos", objectives())
    const list = (defined.value as PhpRecord).objetivos as PhpRecord
    expect(list).not.toHaveProperty("sameCountAs")
    expect(list.items).not.toHaveProperty("copyFrom")
    const written = notationBlock(defined, notationNames([]))
    expect((written.campos as PhpRecord).objetivos).toEqual({ tipo: "lista", titulo: "objetivo", minimo: 1, maximo: 8, inicial: 1, elemento: { tipo: "texto largo", ayuda: "Escribe el resultado." } })
  })

  it("rechaza en español una referencia mal escrita o puesta donde no va", () => {
    const at = "blocks.resultados_aprendizaje.campos.resultados"
    expect(errors(() => define("resultados_aprendizaje", results("objetivos")))).toEqual([
      `${at}.misma_cantidad_que: escriba «clave_del_campo/ruta», por ejemplo «objetivos_especificos/objetivos».`,
    ])
    expect(errors(() => define("unidades", units(3)))).toEqual([
      "blocks.unidades.campos.unidades.campos.resultado.copiar_de: escriba «clave_del_campo/ruta», por ejemplo «objetivos_especificos/objetivos».",
    ])
    const onText = { ...results(), campos: { resultados: { ...textList(), elemento: { tipo: "texto", misma_cantidad_que: "objetivos_especificos/objetivos" } } } }
    expect(errors(() => define("resultados_aprendizaje", onText))).toEqual([`${at}.elemento: clave desconocida «misma_cantidad_que».`])
    const onList = { ...results(), campos: { resultados: textList({ copiar_de: "objetivos_especificos/objetivos" }) } }
    expect(errors(() => define("resultados_aprendizaje", onList))).toEqual([`${at}: clave desconocida «copiar_de».`])
  })
})

describe("al guardar la plantilla, las listas enlazadas apuntan a otra lista", () => {
  const blocks = (changes: PhpRecord = {}) => ({ objetivos_especificos: objectives(), resultados_aprendizaje: results(), unidades: units(), ...changes })

  it("acepta referencias a una lista y a una lista de textos de otro campo", () => {
    expect(template(blocks())).toEqual([])
  })

  it("rechaza un campo que no existe o que no tiene tabla", () => {
    expect(template(blocks({ resultados_aprendizaje: results("no_existe/objetivos") }))).toEqual([
      "blocks.resultados_aprendizaje.campos.resultados.misma_cantidad_que: «no_existe» no es un campo de la plantilla con una tabla.",
    ])
    expect(template(blocks({ unidades: units("descripcion/resultados") }))).toEqual([
      "blocks.unidades.campos.unidades.campos.resultado.copiar_de: «descripcion» no es un campo de la plantilla con una tabla.",
    ])
  })

  it("rechaza una ruta que no es una lista, o que no es una lista de textos para copiar", () => {
    expect(template(blocks({ resultados_aprendizaje: results("objetivos_especificos/nada") }))).toEqual([
      "blocks.resultados_aprendizaje.campos.resultados.misma_cantidad_que: «objetivos_especificos/nada» no es una lista de la tabla del campo «objetivos_especificos».",
    ])
    expect(template(blocks({ resultados_aprendizaje: results("unidades/unidades.nombre") }))).toEqual([
      "blocks.resultados_aprendizaje.campos.resultados.misma_cantidad_que: «unidades/unidades.nombre» no es una lista de la tabla del campo «unidades».",
    ])
    expect(template(blocks({ unidades: units("unidades/unidades") }))).toEqual([
      "blocks.unidades.campos.unidades.campos.resultado.copiar_de: «unidades/unidades» no es una lista de textos de la tabla del campo «unidades».",
    ])
  })

  it("revisa también lo que se guarda desde el editor visual", () => {
    const current = defineTemplate(toRuntime({ blocks: blocks() }), SECTIONS)
    const visual = (...fields: PhpRecord[]) => errors(() => new DraftRequest(prepareDraft({ version: 1, sections: [{ key: "s", title: "S", fields }] }), current).definition())
    const shown = (key: string, kind: string | null): PhpRecord => ({ ...field(key, kind), label: key })
    expect(visual(shown("objetivos_especificos", "objetivos_especificos"), shown("resultados_aprendizaje", "resultados_aprendizaje"))).toEqual([])
    expect(visual(shown("objetivos_especificos", null), shown("resultados_aprendizaje", "resultados_aprendizaje"))).toEqual([
      "blocks.resultados_aprendizaje.campos.resultados.misma_cantidad_que: «objetivos_especificos» no es un campo de la plantilla con una tabla.",
    ])
  })

  it("no revisa la tabla que ningún campo usa", () => {
    const unused = [{ key: "s", fields: [field("descripcion", null)] }]
    expect(template(blocks({ resultados_aprendizaje: results("no_existe/objetivos") }), unused)).toEqual([])
  })
})
