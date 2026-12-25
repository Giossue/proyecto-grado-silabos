import { createHmac } from "node:crypto"
import { sameText } from "../http/encrypter"
import { isRecord } from "./phpValues"

export type OnlyofficeSettings = { secret: string; documentUrl: string }

type Env = Record<string, string | undefined>

const HEADER = encoded({ alg: "HS256", typ: "JWT" })

export function onlyofficeSettings(env: Env = process.env): OnlyofficeSettings {
  return { secret: env.ONLYOFFICE_JWT_SECRET ?? "", documentUrl: (env.ONLYOFFICE_DOCUMENT_URL || "http://localhost:8000").replace(/(?<!\/)\/+$/, "") }
}

function encoded(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url")
}

function decoded(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"))
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

function signature(content: string, secret: string): string {
  return createHmac("sha256", secret).update(content).digest("base64url")
}

export function signJwt(payload: Record<string, unknown>, secret: string): string {
  if (secret === "") throw new Error("ONLYOFFICE_JWT_SECRET is not configured.")
  const content = `${HEADER}.${encoded(payload)}`
  return `${content}.${signature(content, secret)}`
}

export function verifyJwt(token: string, secret: string, now: number): Record<string, unknown> | null {
  const parts = token.split(".")
  if (secret === "" || parts.length !== 3) return null
  const [header, content, signed] = parts
  if (!sameText(signed, signature(`${header}.${content}`, secret)) || decoded(header)?.alg !== "HS256") return null
  const payload = decoded(content)
  return payload !== null && typeof payload.exp === "number" && payload.exp > now ? payload : null
}
