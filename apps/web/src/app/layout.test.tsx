import { existsSync } from "node:fs"
import path from "node:path"
import type { ReactElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import RootLayout from "@/app/layout"

type FontOptions = { src: string; variable: string; display: string; preload?: boolean }

const fonts = vi.hoisted(() => [] as FontOptions[])

vi.mock("next/font/local", () => ({ default: (options: FontOptions) => (fonts.push(options), { variable: `con${options.variable}` }) }))

type Node = ReactElement<{ children?: unknown; dangerouslySetInnerHTML?: { __html: string } }>

const beforePaint = (): string => {
  const html = RootLayout({ children: null } as never) as Node
  const head = (html.props.children as Node[])[0]!
  const script = (head.props.children as Node[]).find((child) => child.type === "script")!
  return script.props.dangerouslySetInnerHTML!.__html
}

const runBeforePaint = (): boolean => {
  document.documentElement.classList.remove("dark")
  new Function(beforePaint())()
  return document.documentElement.classList.contains("dark")
}

describe("el tema antes de pintar la pantalla", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query === "(prefers-color-scheme: dark)" }) as MediaQueryList)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove("dark")
  })

  it("empieza en claro aunque el sistema esté en oscuro", () => {
    expect(runBeforePaint()).toBe(false)
  })

  it("respeta el tema que la persona eligió", () => {
    localStorage.setItem("silabos:tema", "dark")
    expect(runBeforePaint()).toBe(true)

    localStorage.setItem("silabos:tema", "light")
    expect(runBeforePaint()).toBe(false)
  })
})

describe("las letras de la barra", () => {
  it("se piden antes de pintar, desde archivos que existen, y están disponibles en toda la página", () => {
    const html = RootLayout({ children: null } as never) as ReactElement<{ className: string }>

    expect(fonts.map(({ variable }) => variable)).toEqual(["--font-ueb-script", "--font-inter"])
    for (const { src, preload } of fonts) {
      expect(existsSync(path.resolve("src/app", src)), src).toBe(true)
      expect(preload).not.toBe(false)
    }
    expect(html.props.className).toBe("con--font-ueb-script con--font-inter")
  })

  it("la de marca no enseña otra letra mientras llega", () => {
    expect(fonts.find(({ variable }) => variable === "--font-ueb-script")!.display).toBe("block")
  })
})
