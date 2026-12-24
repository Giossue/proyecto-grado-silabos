// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import * as asn1js from "asn1js"
import * as pkijs from "pkijs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import golden from "./__fixtures__/laravel-signatures-golden.json"
import { ECUADOR_AUTHORITIES, SignatureRejected, signatureSettings, verifyCmsSignature, type SignatureSettings } from "./cmsVerifier"
import { holderMatches } from "./holderMatcher"

let root: string
const bundles: Record<string, string | null> = { none: null }

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "silabos-signatures-"))
  for (const [label, pem] of Object.entries(golden.authorities)) {
    bundles[label] = path.join(root, `${label}.pem`)
    await writeFile(bundles[label], pem)
  }
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

async function outcome(content: string, cms: string, settings: SignatureSettings) {
  try {
    const certificate = await verifyCmsSignature(content, cms, settings)
    return { holder: certificate.holder, serial: certificate.serial, issuer: certificate.issuer, valid_to: new Date(certificate.validTo * 1000).toISOString().replace(".000Z", "+00:00") }
  } catch (error) {
    if (error instanceof SignatureRejected) return { error: error.message }
    throw error
  }
}

const cases = golden.cases.flatMap((item) => Object.entries(item.outcomes).map(([bundle, expected]) => [`${item.name} (${bundle})`, item, bundle, expected] as const))

describe("CmsSignatureVerifier", () => {
  it.each(cases)("%s gives the same outcome as Laravel", async (_name, item, bundle, expected) => {
    const settings: SignatureSettings = { trustedBundle: bundles[bundle], production: false, now: () => golden.now }
    expect(await outcome(item.content, item.cms, settings)).toEqual(expected)
  })

  it("refuses to verify in production without the trusted authorities", async () => {
    const settings: SignatureSettings = { trustedBundle: null, production: true, now: () => golden.now }
    expect(await outcome(golden.statement, golden.cases[0].cms, settings)).toEqual({
      error: "No se puede verificar la firma: falta configurar las entidades certificadoras de confianza. Comuníquelo a Administración.",
    })
  })

  it("accepts only the pinned test certificate without a trusted bundle in production", async () => {
    const item = golden.cases[0]
    const bytes = Buffer.from(item.cms, "base64")
    const asn = asn1js.fromBER(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    const info = new pkijs.ContentInfo({ schema: asn.result })
    const cms = new pkijs.SignedData({ schema: info.content })
    const certificate = cms.certificates?.find((entry) => entry instanceof pkijs.Certificate)
    expect(certificate).toBeInstanceOf(pkijs.Certificate)
    const fingerprint = createHash("sha256").update(Buffer.from(certificate!.toSchema().toBER())).digest("hex")
    const settings: SignatureSettings = { trustedBundle: null, production: true, now: () => golden.now, testCertificateSha256: fingerprint }
    expect((await outcome(item.content, item.cms, settings))).toHaveProperty("holder")
    expect(await outcome(item.content, item.cms, { ...settings, testCertificateSha256: "0".repeat(64) })).toHaveProperty("error")
    expect(await outcome(item.content + " alterado", item.cms, settings)).toHaveProperty("error")
    expect(await outcome(item.content, item.cms, { ...settings, now: () => 9_000_000_000 })).toHaveProperty("error")
  })

  describe("revocation check", () => {
    const valid = () => golden.cases[0]
    const settings = (revocation: SignatureSettings["revocation"]): SignatureSettings => ({ trustedBundle: bundles.root, production: false, now: () => golden.now, revocation })

    it("accepts a certificate whose revocation cannot be checked unless it is required", async () => {
      expect(await outcome(valid().content, valid().cms, settings("off"))).toHaveProperty("holder")
      expect(await outcome(valid().content, valid().cms, settings("best_effort"))).toHaveProperty("holder")
    })

    it("rejects a certificate whose revocation cannot be checked when it is required", async () => {
      expect(await outcome(valid().content, valid().cms, settings("required"))).toEqual({ error: "No se pudo comprobar si el certificado fue revocado. Intente de nuevo en unos minutos." })
    })

    it("does not require the check for the pinned test certificate", async () => {
      const bytes = Buffer.from(valid().cms, "base64")
      const asn = asn1js.fromBER(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
      const cms = new pkijs.SignedData({ schema: new pkijs.ContentInfo({ schema: asn.result }).content })
      const certificate = cms.certificates?.find((entry) => entry instanceof pkijs.Certificate) as pkijs.Certificate
      const fingerprint = createHash("sha256").update(Buffer.from(certificate.toSchema().toBER())).digest("hex")

      expect(await outcome(valid().content, valid().cms, { ...settings("required"), trustedBundle: null, testCertificateSha256: fingerprint })).toHaveProperty("holder")
    })

    it("in production trusts the Ecuadorian authorities taken from FirmaEC unless another bundle is configured", async () => {
      expect(signatureSettings({ APP_ENV: "production" }).trustedBundle).toBe(ECUADOR_AUTHORITIES)
      expect(signatureSettings({ APP_ENV: "production", SIGNATURE_TRUSTED_CA_BUNDLE: "/otra/lista.pem" }).trustedBundle).toBe("/otra/lista.pem")
      expect(signatureSettings({ APP_ENV: "local" }).trustedBundle).toBeNull()
      const bundle = await readFile(ECUADOR_AUTHORITIES, "latin1")
      expect(bundle.match(/-----BEGIN CERTIFICATE-----/g)?.length ?? 0).toBeGreaterThanOrEqual(60)
      expect(bundle).toContain("-----END CERTIFICATE-----")
    })

    it("reads the revocation mode from the environment", () => {
      expect(signatureSettings({ APP_ENV: "production" }).revocation).toBe("best_effort")
      expect(signatureSettings({ APP_ENV: "local" }).revocation).toBe("off")
      expect(signatureSettings({ APP_ENV: "production", SIGNATURE_REVOCATION_CHECK: "required" }).revocation).toBe("required")
    })
  })

  it("normalizes a configured fingerprint and rejects malformed values", () => {
    const pairs = Array(32).fill("AB").join(":")
    expect(signatureSettings({ SIGNATURE_TEST_CERT_SHA256: pairs }).testCertificateSha256).toBe("ab".repeat(32))
    expect(() => signatureSettings({ SIGNATURE_TEST_CERT_SHA256: "123" })).toThrow("La huella del certificado de prueba no es válida.")
  })

  it("fails loudly when the configured bundle file is missing outside production", async () => {
    const settings: SignatureSettings = { trustedBundle: path.join(root, "missing.pem"), production: false, now: () => golden.now }
    await expect(verifyCmsSignature(golden.statement, golden.cases[0].cms, settings)).rejects.toThrow("No se encontró el archivo de entidades certificadoras de confianza.")
  })
})

describe("SignerHolderMatcher", () => {
  it.each(golden.holders.map((item) => [item.holder, item.account, item.matches] as const))("«%s» against «%s» is %s", (holder, account, matches) => {
    expect(holderMatches(holder, account)).toBe(matches)
  })
})
