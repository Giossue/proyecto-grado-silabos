// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DOCUMENT_COLORS } from "@/lib/documentPalette"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")

const declarations = (selector: RegExp): Record<string, string> =>
  Object.fromEntries(
    [...css.matchAll(new RegExp(`^${selector.source}\\s*\\{([^{}]*)\\}`, "gm"))].flatMap((block) =>
      [...block[1]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((item) => [item[1]!, item[2]!.trim()]),
    ),
  )

const light = { ...declarations(/:root/), ...declarations(/:root,\s*\.theme-light,\s*\.template-sheet/) }
const dark = { ...light, ...declarations(/\.dark/) }

const resolve = (theme: Record<string, string>, name: string): string => {
  const value = theme[`--${name}`]
  if (value === undefined) throw new Error(`Sin definir: --${name}`)
  const reference = /^var\(--([\w-]+)\)$/.exec(value)
  return reference ? resolve(theme, reference[1]!) : value
}

const oklab = (color: string): [number, number, number] => {
  const mix = /^color-mix\(in oklab, (oklch\([^)]+\)) ([\d.]+)%, (oklch\([^)]+\))\)$/.exec(color)
  if (mix) {
    const share = Number(mix[2]) / 100
    const [first, second] = [oklab(mix[1]!), oklab(mix[3]!)]
    return first.map((part, index) => part * share + second[index]! * (1 - share)) as [number, number, number]
  }
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(color)
  if (!match) throw new Error(`Color no admitido: ${color}`)
  const [lightness, chroma, hue] = match.slice(1).map(Number) as [number, number, number]
  return [lightness, chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)]
}

const linearRgb = (color: string): number[] => {
  const hex = /^#([\da-f]{6})$/i.exec(color)
  if (hex) return [0, 2, 4].map((start) => parseInt(hex[1]!.slice(start, start + 2), 16) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
  const [lightness, a, b] = oklab(color)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((part) => Math.min(1, Math.max(0, part)))
}

const luminance = (color: string): number => {
  const [red, green, blue] = linearRgb(color) as [number, number, number]
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

const contrast = (theme: Record<string, string>, foreground: string, background: string): number => {
  const [high, low] = [luminance(resolve(theme, foreground)), luminance(resolve(theme, background))].sort((x, y) => y - x) as [number, number]
  return (high + 0.05) / (low + 0.05)
}

const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["primary-foreground", "primary"],
  ["primary-readable", "card"],
  ["button-primary-foreground", "button-primary"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["destructive-text", "card"],
  ["destructive-foreground", "destructive"],
  ["success-soft-foreground", "card"],
  ["success-foreground", "success"],
  ["warning-soft-foreground", "card"],
  ["warning-foreground", "warning"],
  ["notice-foreground", "card"],
  ["notice-foreground", "notice"],
  ["sidebar-foreground", "sidebar-background"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["sidebar-muted-foreground", "sidebar-background"],
  ["destructive-soft-foreground", "destructive-soft"],
  ["success-soft-foreground", "success-soft"],
  ["warning-soft-foreground", "warning-soft"],
  ["info-foreground", "info"],
  ["info-soft-foreground", "info-soft"],
]

describe("colores de la guía de diseño de la UEB", () => {
  it("usa el azul, el rojo y los fondos de la guía", () => {
    expect(resolve(light, "primary")).toBe("oklch(0.391 0.06 248)")
    expect(resolve(light, "button-primary")).toBe("oklch(0.391 0.06 248)")
    expect(resolve(light, "warning")).toBe("oklch(0.773 0.143 80.5)")
    expect(resolve(light, "input")).toBe("oklch(0.62 0.004 250)")
    expect(resolve(dark, "destructive")).toBe("oklch(0.533 0.165 25.1)")
    expect(resolve(dark, "success")).toBe("oklch(0.47 0.12 129.7)")
    expect(resolve(light, "sidebar-background")).toBe("oklch(0.2 0.045 250)")
    expect(resolve(light, "sidebar-accent")).toBe("oklch(0.452 0.127 20.7)")
    expect(resolve(light, "navbar-border")).toBe("oklch(0.533 0.165 25.1)")
    expect(resolve(light, "destructive")).toBe("oklch(0.533 0.165 25.1)")
    expect(resolve(light, "foreground")).toBe("oklch(0.33 0.004 17)")
    expect(resolve(dark, "primary")).toBe("oklch(0.74 0.075 252.5)")
  })

  it("el tema claro no usa blanco puro y el fondo queda un poco más oscuro que las tarjetas", () => {
    const level = (token: string): number => Number(/^oklch\(([\d.]+) /.exec(resolve(light, token))![1])
    for (const token of ["background", "card", "popover"]) expect(level(token)).toBeLessThan(1)
    expect(level("background")).toBeLessThanOrEqual(0.95)
    expect(level("card") - level("background")).toBeGreaterThanOrEqual(0.03)
    expect(level("popover")).toBeGreaterThanOrEqual(level("card"))
    expect(resolve(light, "document-sheet-paper")).toBe("#ffffff")
  })

  it("el tema oscuro no es casi negro y separa fondo, tarjetas, ventanas y bordes", () => {
    const level = (token: string): number => Number(/^oklch\(([\d.]+) /.exec(resolve(dark, token))![1])
    expect(level("background")).toBeGreaterThanOrEqual(0.22)
    expect(level("card") - level("background")).toBeGreaterThanOrEqual(0.045)
    expect(level("popover") - level("card")).toBeGreaterThanOrEqual(0.025)
    expect(level("border") - level("card")).toBeGreaterThanOrEqual(0.11)
    expect(level("muted")).toBeGreaterThan(level("card"))
  })

  it("las flechas de prerrequisito de la malla se distinguen en el tema oscuro (3:1) y en claro siguen en el rojo de la guía", () => {
    const lane = { ...dark, ...declarations(/\.dark \.curriculum-canvas/) }
    for (const surface of ["background", "card", "curriculum-lane"]) expect(contrast(lane, "curriculum-prerequisite", surface)).toBeGreaterThanOrEqual(3)
    expect(resolve(light, "curriculum-prerequisite")).toBe("oklch(0.533 0.165 25.1)")
  })

  it("las marcas de la malla en la revisión se leen en los dos temas: texto del documento sobre el gris del pliego, que siempre usa los colores claros (AA)", () => {
    const [high, low] = [luminance(DOCUMENT_COLORS.text), luminance(resolve(light, "muted"))].sort((x, y) => y - x) as [number, number]
    expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ["claro", light],
    ["oscuro", dark],
  ] as const)("el texto se lee en el tema %s (contraste AA)", (_name, theme) => {
    const unreadable = TEXT_PAIRS.map(([foreground, background]) => [`${foreground} sobre ${background}`, Number(contrast(theme, foreground, background).toFixed(2))] as const).filter(
      ([, ratio]) => ratio < 4.5,
    )
    expect(unreadable).toEqual([])
  })
})
