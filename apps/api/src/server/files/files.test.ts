// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import golden from "./__fixtures__/files-golden.json"
import { detectMimeType } from "./mimeType"
import { clientBasename, clientExtension, phpIniBytes, postTooLarge } from "./uploads"

const fixture = (name: string) => readFileSync(path.join(__dirname, "__fixtures__", "files", name))
const cases = Object.entries(golden as Record<string, { mime: string }>)

describe("detectMimeType (PHP finfo, libmagic 5.46)", () => {
  it.each(cases)("%s answers the same MIME type as PHP", (name, expected) => {
    expect(detectMimeType(fixture(name))).toBe(expected.mime)
  })
})

describe("uploads", () => {
  it("reads PHP size shorthands like post_max_size", () => {
    expect([phpIniBytes("32M"), phpIniBytes("8m"), phpIniBytes("1G"), phpIniBytes("512K"), phpIniBytes("1000")]).toEqual([33554432, 8388608, 1073741824, 524288, 1000])
  })

  it("answers 413 in Spanish above the limit and nothing at the limit", async () => {
    const request = (length: string) => new Request("http://localhost/x", { method: "POST", headers: { "content-length": length } })
    const response = postTooLarge(request("33554433"), 33554432) as Response
    expect(response.status).toBe(413)
    expect(await response.text()).toBe('{"message":"El archivo es demasiado grande."}')
    expect(postTooLarge(request("33554432"), 33554432)).toBeNull()
  })

  it("keeps the client name without its directories, as Symfony does", () => {
    expect(clientBasename("C:\\Users\\docs\\Plan.PDF")).toBe("Plan.PDF")
    expect(clientExtension("Plan.final.PDF")).toBe("PDF")
    expect(clientExtension(".pdf")).toBe("pdf")
    expect(clientExtension("sin-extension")).toBe("")
  })
})
