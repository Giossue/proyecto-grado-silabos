import { act, cleanup, render } from "@testing-library/react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Skeleton } from "@/components/ui/skeleton"

describe("Skeleton", () => {
  afterEach(cleanup)

  it("usa un color semántico neutral que se adapta a ambos temas", () => {
    const { container } = render(<Skeleton />)

    expect(
      container.querySelector('[data-slot="skeleton"]')?.classList
    ).toContain("bg-muted-foreground/25")
  })

  it("lo recorre un brillo para que se note que está cargando", () => {
    const { container } = render(<Skeleton />)

    expect(container.querySelector('[data-slot="skeleton"]')?.classList).toContain("skeleton-shine")
  })

  it("al recargar, el navegador dibuja lo mismo que mandó el servidor aunque pase tiempo entre un esqueleto y otro", async () => {
    let now = 1000
    vi.spyOn(performance, "now").mockImplementation(() => (now += 30))
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const screen = <div><Skeleton /><Skeleton /><Skeleton /></div>
    const host = document.createElement("div")
    host.innerHTML = renderToString(screen)
    const mismatches: unknown[] = []
    const root = await act(async () => hydrateRoot(host, screen, { onRecoverableError: (error) => mismatches.push(error) }))

    expect(errors).not.toHaveBeenCalled()
    expect(mismatches).toEqual([])
    expect([...host.querySelectorAll("[data-slot=skeleton]")].map((item) => item.getAttribute("style"))).toEqual([null, null, null])
    act(() => root.unmount())
    vi.restoreAllMocks()
  })
})
