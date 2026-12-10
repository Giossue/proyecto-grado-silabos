// @vitest-environment node
import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import { onlyofficeSettings, signJwt, verifyJwt } from "./onlyoffice"

const SECRET = "clave-de-onlyoffice"
const NOW = 1_800_000_000
const PAYLOAD = { uso: "documento", exp: NOW + 60 }

const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

function token(header: unknown, payload: unknown, algorithm = "sha256", secret = SECRET): string {
  const content = `${encoded(header)}.${encoded(payload)}`
  return `${content}.${createHmac(algorithm, secret).update(content).digest("base64url")}`
}

describe("onlyofficeSettings", () => {
  it("reads the secret and the address of the document, without the trailing slash", () => {
    expect(onlyofficeSettings({})).toEqual({ secret: "", documentUrl: "http://localhost:8000" })
    expect(onlyofficeSettings({ ONLYOFFICE_JWT_SECRET: "", ONLYOFFICE_DOCUMENT_URL: "" })).toEqual({ secret: "", documentUrl: "http://localhost:8000" })
    expect(onlyofficeSettings({ ONLYOFFICE_JWT_SECRET: SECRET, ONLYOFFICE_DOCUMENT_URL: "http://api:8000//" })).toEqual({ secret: SECRET, documentUrl: "http://api:8000" })
  })
})

describe("JWT", () => {
  it("signs with HS256 as the standard says", () => {
    expect(signJwt({ sub: "1234567890", name: "John Doe", iat: 1516239022 }, "your-256-bit-secret")).toBe(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    )
  })

  it("returns the content of a token it signed until it expires", () => {
    const signed = signJwt(PAYLOAD, SECRET)

    expect(verifyJwt(signed, SECRET, NOW)).toEqual(PAYLOAD)
    expect(verifyJwt(signed, SECRET, NOW + 59)).toEqual(PAYLOAD)
    expect(verifyJwt(signed, SECRET, NOW + 60)).toBeNull()
  })

  it.each([
    ["an empty text", ""],
    ["a text that is not a token", "hola"],
    ["two parts", signJwt(PAYLOAD, SECRET).split(".").slice(0, 2).join(".")],
    ["no signature", `${signJwt(PAYLOAD, SECRET).split(".").slice(0, 2).join(".")}.`],
    ["four parts", `${signJwt(PAYLOAD, SECRET)}.x`],
    ["another secret", signJwt(PAYLOAD, "otra")],
    ["another payload", [encoded({ alg: "HS256", typ: "JWT" }), encoded({ ...PAYLOAD, exp: NOW + 999 }), signJwt(PAYLOAD, SECRET).split(".")[2]].join(".")],
    ["a signature with extra characters", `${signJwt(PAYLOAD, SECRET)}=`],
    ["alg none without a signature", `${encoded({ alg: "none" })}.${encoded(PAYLOAD)}.`],
    ["alg none signed with the secret", token({ alg: "none" }, PAYLOAD)],
    ["alg HS512", token({ alg: "HS512", typ: "JWT" }, PAYLOAD, "sha512")],
    ["no alg", token({}, PAYLOAD)],
    ["a payload that is not an object", token({ alg: "HS256" }, "texto")],
    ["no expiration", token({ alg: "HS256" }, { uso: "documento" })],
    ["an expiration that is not a number", token({ alg: "HS256" }, { uso: "documento", exp: "9999999999" })],
  ])("rejects %s", (_reason, value) => {
    expect(verifyJwt(value, SECRET, NOW)).toBeNull()
  })

  it("signs and accepts nothing without a secret", () => {
    expect(() => signJwt(PAYLOAD, "")).toThrow("ONLYOFFICE_JWT_SECRET")
    expect(verifyJwt(token({ alg: "HS256" }, PAYLOAD, "sha256", ""), "", NOW)).toBeNull()
  })
})
