// @vitest-environment node
import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"
import { ANONYMOUS_BODY_LIMIT, rawBodyMiddleware } from "./raw-body.middleware"

const send = (bytes: number, cookie?: string) => {
  const request = Object.assign(new EventEmitter(), { method: "POST", headers: { cookie }, destroy: vi.fn(), rawBody: undefined as Buffer | undefined })
  const json = vi.fn()
  const status = vi.fn(() => ({ json }))
  const next = vi.fn()
  rawBodyMiddleware(request as never, { status } as never, next)
  request.emit("data", Buffer.alloc(bytes))
  request.emit("end")
  return { request, status, next }
}

describe("rawBodyMiddleware", () => {
  it("sin sesión solo recibe lo que cabe en un formulario de ingreso", () => {
    expect(send(ANONYMOUS_BODY_LIMIT).next).toHaveBeenCalledTimes(1)
    const refused = send(ANONYMOUS_BODY_LIMIT + 1)
    expect(refused.status).toHaveBeenCalledWith(401)
    expect(refused.request.destroy).toHaveBeenCalledTimes(1)
    expect(refused.next).not.toHaveBeenCalled()
  })

  it.each(["silabos-ueb.session_token=abc", "tema=1; __Secure-silabos-ueb.session_token=abc"])("con sesión recibe archivos: %s", (cookie) => {
    const { next, request } = send(5 * 1024 * 1024, cookie)
    expect(next).toHaveBeenCalledTimes(1)
    expect(request.rawBody).toHaveLength(5 * 1024 * 1024)
  })
})
