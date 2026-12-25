import type { NextFunction, Response } from "express"
import type { ApiRequest } from "../http/web-request"

export const RAW_BODY_LIMIT = 64 * 1024 * 1024
/** Sin sesión solo se ingresa, se activa la cuenta o se recupera la contraseña: nada de eso pesa más. */
export const ANONYMOUS_BODY_LIMIT = 64 * 1024

const bodyLimit = (request: ApiRequest): number => (/(^|[.;\s])session_token=/.test(request.headers.cookie ?? "") ? RAW_BODY_LIMIT : ANONYMOUS_BODY_LIMIT)

export function rawBodyMiddleware(request: ApiRequest, response: Response, next: NextFunction): void {
  if (request.method === "GET" || request.method === "HEAD") return next()
  const limit = bodyLimit(request)
  const chunks: Buffer[] = []
  let size = 0
  let failed = false
  request.on("data", (chunk: Buffer) => {
    size += chunk.length
    if (size > limit && !failed) {
      failed = true
      if (limit === ANONYMOUS_BODY_LIMIT) response.status(401).json({ message: "Unauthenticated." })
      else response.status(413).json({ message: "" })
      request.destroy()
      return
    }
    if (!failed) chunks.push(chunk)
  })
  request.on("end", () => {
    if (failed) return
    request.rawBody = Buffer.concat(chunks)
    next()
  })
  request.on("error", (error) => {
    if (!failed) next(error)
  })
}
