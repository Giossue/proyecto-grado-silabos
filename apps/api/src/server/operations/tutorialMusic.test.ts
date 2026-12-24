// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { TUTORIAL_MUSIC_PATH, tutorialMusic } from "./tutorialMusic"

const MUSIC = Buffer.from("ID3 música de fondo")
const request = (headers: Record<string, string> = {}): Request => new Request("http://localhost/api/v1/help/tutorial-music", { headers })

let root: string
const kept = { path: process.env.STORAGE_PATH, driver: process.env.STORAGE_DRIVER }

describe("música de los tutoriales", () => {
  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), "silabos-musica-"))
    process.env.STORAGE_PATH = root
    process.env.STORAGE_DRIVER = "local"
  })

  afterAll(async () => {
    for (const [name, value] of [["STORAGE_PATH", kept.path], ["STORAGE_DRIVER", kept.driver]] as const) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    await rm(root, { recursive: true, force: true })
  })

  it("sin el archivo contesta vacío, sin error, y no lo deja en memoria", async () => {
    const response = await tutorialMusic(request())
    expect(response.status).toBe(204)
    expect(response.headers.get("cache-control")).toContain("no-store")
  })

  it("entrega el archivo guardado, entero o por partes, y el navegador lo recuerda un día", async () => {
    const target = path.join(root, "private", TUTORIAL_MUSIC_PATH)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, MUSIC)

    const whole = await tutorialMusic(request())
    expect(whole.status).toBe(200)
    expect(whole.headers.get("content-type")).toBe("audio/mpeg")
    expect(whole.headers.get("cache-control")).toContain("max-age=86400")
    expect(Buffer.from(await whole.arrayBuffer())).toEqual(MUSIC)

    const part = await tutorialMusic(request({ range: "bytes=0-2" }))
    expect(part.status).toBe(206)
    expect(await part.text()).toBe("ID3")
  })
})
