// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest"
import { phpTrim } from "../configuration/phpValues"
import { phpQuery, requestInput } from "./input"
import { trimInput } from "./request"

const query = (text: string) => phpQuery(new URL(`http://x/?${text}`))
const form = (text: string) => requestInput(new Request("http://x/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: text }))
const json = (text: string) => requestInput(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json" }, body: text }))
const took = async (work: () => unknown): Promise<number> => {
  const from = performance.now()
  await work()
  return performance.now() - from
}

describe("datos preparados para dañar el servidor", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).dañado
  })

  it.each(["__proto__[dañado]=si", "a[__proto__][dañado]=si", "a[b][__proto__][dañado]=si", "constructor[prototype][dañado]=si", "a[constructor][prototype][dañado]=si"])(
    "«%s» no cambia los objetos del servidor, ni en la dirección ni en un formulario",
    async (text) => {
      query(text)
      await form(text)
      expect(({} as Record<string, unknown>).dañado).toBeUndefined()
    },
  )

  it("en un JSON se descarta la clave reservada y se conserva lo demás", async () => {
    const input = await json('{"nombre":"Ana","__proto__":{"dañado":"si"},"datos":{"__proto__":{"dañado":"si"},"ok":"1"}}')
    expect(input).toEqual({ nombre: "Ana", datos: { ok: "1" } })
    expect(Object.keys(input)).toEqual(["nombre", "datos"])
    expect((input as Record<string, unknown>).dañado).toBeUndefined()
  })

  it("miles de espacios en medio de un texto no lo dejan trabado", async () => {
    const text = `a${" ".repeat(200_000)}a`
    expect(await took(() => trimInput(text))).toBeLessThan(500)
    expect(await took(() => phpTrim(text))).toBeLessThan(500)
    expect(trimInput(`  ${text}\t `)).toBe(text)
    expect(phpTrim(` \n${text}\0 `)).toBe(text)
  })

  it("miles de valores en una lista tampoco, y conservan su orden", async () => {
    const input = query("a[]=1&".repeat(20_000))
    expect(Object.keys(input.a as object)).toHaveLength(20_000)
    expect(await took(() => query("a[]=1&".repeat(20_000)))).toBeLessThan(1_500)
  })

  it("ni un nombre larguísimo", async () => {
    const name = `sections.${".fields.".repeat(20_000)}`
    expect(await took(() => json(JSON.stringify({ [name]: " x " })))).toBeLessThan(500)
  })

  it("ni miles de corchetes sin cerrar en un nombre", async () => {
    expect(await took(() => form(`${"a[".repeat(30_000)}=1&b=2`))).toBeLessThan(200)
    expect(await form(`${"a[".repeat(30_000)}=1&b=2`)).toEqual({ b: "2" })
  })

  it("las listas se numeran como antes", () => {
    expect(query("a[]=1&a[5]=2&a[]=3&a[-4]=4&a[]=5&a[x]=6&b[][c]=1&b[][c]=2")).toEqual({ a: { "0": "1", "5": "2", "6": "3", "-4": "4", "7": "5", x: "6" }, b: { "0": { c: "1" }, "1": { c: "2" } } })
  })

  it("se conservan sin recortar los mismos campos que antes", async () => {
    const kept = ["password", "content", "content.x", "content.x.y", "values.a.b", "sections.0.fields.1.content", "sections.0.fields.1.content.2.3", "secciones.0.campos.1.contenido.a.b", "block_changes.1.layout.2.text", "tablas.0.diseño.1.2"]
    const trimmed = ["passwords", "contents", "xcontent", "values", "sections.0.fields", "sections.fields.content", "tablas.0.diseño.1", "nombre"]
    for (const [names, expected] of [[kept, " x "], [trimmed, "x"]] as const) for (const name of names) expect([name, (await json(JSON.stringify({ [name]: " x " })))[name]]).toEqual([name, expected])
  })
})
