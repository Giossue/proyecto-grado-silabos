import { lookup } from "node:dns/promises"
import { isIP } from "node:net"
import { webcrypto } from "node:crypto"
import * as pkijs from "pkijs"
import { secondsOf } from "./certificateFields"

export type RevocationStatus = "good" | "revoked" | "unknown"
export type RevocationMode = "off" | "best_effort" | "required"
export type RevocationRequest = { method: "GET" | "POST"; body?: Uint8Array; contentType?: string }
export type RevocationFetcher = (url: string, request: RevocationRequest) => Promise<Uint8Array | null>

const AUTHORITY_INFO_ACCESS = "1.3.6.1.5.5.7.1.1"
const CRL_DISTRIBUTION_POINTS = "2.5.29.31"
const OCSP_METHOD = "1.3.6.1.5.5.7.48.1"
const URI = 6
const MAX_BYTES = 8 * 1024 * 1024
const TIMEOUT_MS = 5000
const MAX_URLS = 3
const engine = new pkijs.CryptoEngine({ name: "node", crypto: webcrypto as unknown as Crypto })

export function revocationMode(value: string | undefined, production: boolean): RevocationMode {
  const mode = value?.trim().toLowerCase()
  if (mode === undefined || mode === "") return production ? "best_effort" : "off"
  if (mode === "off" || mode === "best_effort" || mode === "required") return mode
  throw new Error("SIGNATURE_REVOCATION_CHECK debe ser off, best_effort o required.")
}

function extension(certificate: pkijs.Certificate, id: string): pkijs.Extension | null {
  return certificate.extensions?.find((item) => item.extnID === id) ?? null
}

function httpUrls(names: pkijs.GeneralName[]): string[] {
  return names
    .filter((name) => name.type === URI && typeof name.value === "string")
    .map((name) => name.value as string)
    .filter((url) => /^https?:\/\//i.test(url))
}

export function ocspUrls(certificate: pkijs.Certificate): string[] {
  const parsed = extension(certificate, AUTHORITY_INFO_ACCESS)?.parsedValue as pkijs.InfoAccess | undefined
  if (!parsed) return []
  return httpUrls(parsed.accessDescriptions.filter((item) => item.accessMethod === OCSP_METHOD).map((item) => item.accessLocation)).slice(0, MAX_URLS)
}

export function crlUrls(certificate: pkijs.Certificate): string[] {
  const parsed = extension(certificate, CRL_DISTRIBUTION_POINTS)?.parsedValue as pkijs.CRLDistributionPoints | undefined
  if (!parsed) return []
  const names = parsed.distributionPoints.flatMap((point) => (Array.isArray(point.distributionPoint) ? (point.distributionPoint as pkijs.GeneralName[]) : []))
  return httpUrls(names).slice(0, MAX_URLS)
}

function arrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

async function ocspStatus(certificate: pkijs.Certificate, issuer: pkijs.Certificate, url: string, fetcher: RevocationFetcher): Promise<RevocationStatus> {
  const request = new pkijs.OCSPRequest()
  await request.createForCertificate(certificate, { hashAlgorithm: "SHA-256", issuerCertificate: issuer }, engine)
  const body = new Uint8Array(request.toSchema(true).toBER(false))
  const answer = await fetcher(url, { method: "POST", body, contentType: "application/ocsp-request" })
  if (answer === null) return "unknown"
  const response = pkijs.OCSPResponse.fromBER(arrayBuffer(answer))
  if (response.responseStatus.valueBlock.valueDec !== 0 || !response.responseBytes) return "unknown"
  const basic = pkijs.BasicOCSPResponse.fromBER(arrayBuffer(response.responseBytes.response.valueBlock.valueHexView))
  if (!basic.certs?.length) basic.certs = [issuer]
  if (!(await basic.verify({ trustedCerts: [issuer] }, engine))) return "unknown"
  const status = await response.getCertificateStatus(certificate, issuer, engine)
  if (!status.isForCertificate) return "unknown"
  return status.status === 0 ? "good" : status.status === 1 ? "revoked" : "unknown"
}

async function crlStatus(certificate: pkijs.Certificate, issuer: pkijs.Certificate, url: string, fetcher: RevocationFetcher, now: number): Promise<RevocationStatus> {
  const answer = await fetcher(url, { method: "GET" })
  if (answer === null) return "unknown"
  const list = pkijs.CertificateRevocationList.fromBER(arrayBuffer(answer))
  if (!(await list.verify({ issuerCertificate: issuer }, engine))) return "unknown"
  if (list.nextUpdate && secondsOf(list.nextUpdate.value) < now) return "unknown"
  return list.isCertificateRevoked(certificate) ? "revoked" : "good"
}

async function firstAnswer(urls: string[], ask: (url: string) => Promise<RevocationStatus>): Promise<RevocationStatus> {
  for (const url of urls) {
    try {
      const status = await ask(url)
      if (status !== "unknown") return status
    } catch {
      continue
    }
  }
  return "unknown"
}

export async function certificateRevocation(certificate: pkijs.Certificate, issuer: pkijs.Certificate, fetcher: RevocationFetcher, now: number): Promise<RevocationStatus> {
  const ocsp = await firstAnswer(ocspUrls(certificate), (url) => ocspStatus(certificate, issuer, url, fetcher))
  if (ocsp !== "unknown") return ocsp
  return firstAnswer(crlUrls(certificate), (url) => crlStatus(certificate, issuer, url, fetcher, now))
}

export function isPublicAddress(address: string): boolean {
  const version = isIP(address)
  if (version === 4) {
    const [a = 0, b = 0] = address.split(".").map(Number)
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    return true
  }
  if (version === 6) {
    const lower = address.toLowerCase()
    if (lower === "::" || lower === "::1" || lower.startsWith("fe80") || lower.startsWith("fc") || lower.startsWith("fd")) return false
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower)
    return mapped ? isPublicAddress(mapped[1] ?? "") : true
  }
  return false
}

export const fetchRevocationData: RevocationFetcher = async (url, request) => {
  const target = new URL(url)
  if (target.protocol !== "http:" && target.protocol !== "https:") return null
  const addresses = isIP(target.hostname) ? [{ address: target.hostname }] : await lookup(target.hostname, { all: true })
  if (addresses.length === 0 || !addresses.every((item) => isPublicAddress(item.address))) return null
  const response = await fetch(target, {
    method: request.method,
    body: request.body === undefined ? undefined : arrayBuffer(request.body),
    headers: request.contentType ? { "content-type": request.contentType } : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) return null
  const declared = Number(response.headers.get("content-length") ?? 0)
  if (declared > MAX_BYTES) return null
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of (response.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength
    if (size > MAX_BYTES) return null
    parts.push(part)
  }
  return new Uint8Array(Buffer.concat(parts))
}
