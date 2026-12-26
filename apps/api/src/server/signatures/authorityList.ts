import { createHash } from "node:crypto"
import JSZip from "jszip"
import * as pkijs from "pkijs"
import { nameEntries, secondsOf } from "./certificateFields"

export type AuthorityCertificate = { fingerprint: string; entity: string; name: string; validTo: number; root: boolean }
export type AuthorityState = "vigente" | "por_vencer" | "vencida"
export type AuthorityEntity = { name: string; certificates: number; valid_to: number; state: AuthorityState }
export type AuthorityDifference = { missing: AuthorityCertificate[]; withdrawn: AuthorityCertificate[] }

const PEM = /-----BEGIN CERTIFICATE-----([^-]*)-----END CERTIFICATE-----/g
const BASIC_CONSTRAINTS = "2.5.29.19"
const SOON_SECONDS = 60 * 86_400
const SOURCE_FILE = /\/certificate\/ec\/[^/]+\/cert\/[^/]+\.java$/
const MAX_FILES = 5000
const MAX_FILE_BYTES = 512 * 1024
const MIN_OFFICIAL = 20

const ENTITIES: [RegExp, string][] = [
  [/alpha technologies/i, "Alpha Technologies"],
  [/^anf/i, "ANFAC Ecuador"],
  [/appfirmas/i, "Appfirmas"],
  [/argosdata/i, "ArgosData"],
  [/banco central/i, "Banco Central del Ecuador"],
  [/consejo de la judicatura/i, "Consejo de la Judicatura"],
  [/corpnewbest/i, "Corpnewbest"],
  [/darkcam/i, "Darkcam"],
  [/datilmedia/i, "Datilmedia (Datil)"],
  [/registro civil/i, "Registro Civil"],
  [/firmasegura/i, "Firmasegura"],
  [/lazzate/i, "Lazzate"],
  [/letmi/i, "Letmi Ecuador"],
  [/primecorelat/i, "Primecorelat (Prime Core)"],
  [/security data/i, "Security Data"],
  [/uanataca/i, "Uanataca"],
]

export class UnreadableAuthorities extends Error {}

/** Nulo si no es de una entidad: la fuente oficial trae también el certificado de una persona. */
function authorityOf(base64: string): AuthorityCertificate | null {
  const bytes = Buffer.from(base64.replace(/\s+/g, ""), "base64")
  let certificate: pkijs.Certificate
  try {
    certificate = pkijs.Certificate.fromBER(new Uint8Array(bytes).buffer)
  } catch {
    throw new UnreadableAuthorities("Un certificado de la lista no se puede leer.")
  }
  const constraints = certificate.extensions?.find((extension) => extension.extnID === BASIC_CONSTRAINTS)?.parsedValue as pkijs.BasicConstraints | undefined
  const root = certificate.issuer.isEqual(certificate.subject)
  if (!root && constraints?.cA !== true) return null
  const entries = nameEntries(certificate.subject)
  const value = (key: string): string => entries.find(([name]) => name === key)?.[1][0]?.trim() ?? ""
  const organization = value("O") || value("CN")
  return {
    fingerprint: createHash("sha256").update(bytes).digest("hex"),
    entity: ENTITIES.find(([pattern]) => pattern.test(organization))?.[1] ?? organization,
    name: value("CN") || organization,
    validTo: secondsOf(certificate.notAfter.value),
    root,
  }
}

export function authoritiesIn(pem: string): AuthorityCertificate[] {
  const found = new Map<string, AuthorityCertificate>()
  for (const [, body] of pem.matchAll(PEM)) {
    const authority = authorityOf(body)
    if (authority !== null) found.set(authority.fingerprint, authority)
  }
  return [...found.values()]
}

const STRING_LITERAL = /"((?:[^"\\]|\\.)*)"/g

const literalsOf = (source: string): string => [...source.matchAll(STRING_LITERAL)].map(([, text]) => text.replace(/\\[nr]/g, "\n")).join("")

/** La librería oficial guarda cada certificado como texto dentro de su código. */
export async function officialAuthorities(archive: Uint8Array): Promise<AuthorityCertificate[]> {
  const zip = await JSZip.loadAsync(archive).catch(() => null)
  if (zip === null) throw new UnreadableAuthorities("La fuente oficial no entregó un archivo válido.")
  const files = Object.values(zip.files)
  if (files.length > MAX_FILES) throw new UnreadableAuthorities("La fuente oficial entregó demasiados archivos.")
  const found = new Map<string, AuthorityCertificate>()
  for (const file of files) {
    if (file.dir || !SOURCE_FILE.test(file.name)) continue
    const size = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0
    if (size > MAX_FILE_BYTES) throw new UnreadableAuthorities("Un archivo de la fuente oficial es demasiado grande.")
    const text = literalsOf(await file.async("string"))
    if (text.includes("BEGIN CERTIFICATE") && text.match(PEM) === null) throw new UnreadableAuthorities("La fuente oficial cambió de formato.")
    for (const authority of authoritiesIn(text)) found.set(authority.fingerprint, authority)
  }
  if (found.size < MIN_OFFICIAL) throw new UnreadableAuthorities("La fuente oficial cambió de formato.")
  return [...found.values()]
}

/** Los vencidos no cuentan: ya no pueden emitir una firma que se acepte. */
export function differenceBetween(own: AuthorityCertificate[], official: AuthorityCertificate[], now: number): AuthorityDifference {
  const known = new Set(own.map(({ fingerprint }) => fingerprint))
  const listed = new Set(official.map(({ fingerprint }) => fingerprint))
  return {
    missing: official.filter(({ fingerprint, validTo }) => validTo > now && !known.has(fingerprint)),
    withdrawn: own.filter(({ fingerprint, validTo }) => validTo > now && !listed.has(fingerprint)),
  }
}

export function differenceKey({ missing, withdrawn }: AuthorityDifference): string {
  const marks = [...missing.map(({ fingerprint }) => `+${fingerprint}`), ...withdrawn.map(({ fingerprint }) => `-${fingerprint}`)]
  return createHash("sha256").update(marks.toSorted().join("\n")).digest("hex").slice(0, 32)
}

export function entitiesOf(certificates: AuthorityCertificate[], now: number): AuthorityEntity[] {
  return [...Map.groupBy(certificates, ({ entity }) => entity)]
    .map(([name, group]) => {
      const issuing = group.filter(({ root }) => !root)
      const validTo = Math.max(...(issuing.length > 0 ? issuing : group).map((certificate) => certificate.validTo))
      const state: AuthorityState = validTo <= now ? "vencida" : validTo <= now + SOON_SECONDS ? "por_vencer" : "vigente"
      return { name, certificates: group.length, valid_to: validTo, state }
    })
    .toSorted((left, right) => left.name.localeCompare(right.name, "es"))
}
