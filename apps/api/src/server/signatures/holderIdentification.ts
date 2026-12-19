import { isValidCedula } from "@silabos/shared/lib/cedula"
import * as asn1js from "asn1js"
import type * as pkijs from "pkijs"
import { nameEntries } from "./certificateFields"

const SUBJECT_ALT_NAME = "2.5.29.17"
const OTHER_NAME = 0
const CONTEXT_SPECIFIC = 3
const TEN_DIGITS = /(?<!\d)\d{10}(?!\d)/g

function cedulaIn(text: string): string | null {
  return (text.match(TEN_DIGITS) ?? []).find(isValidCedula) ?? null
}

function textsOf(block: unknown): string[] {
  if (block instanceof asn1js.BaseStringBlock) return [block.getValue()]
  const inner = (block as { valueBlock?: { value?: unknown } } | null)?.valueBlock?.value
  return Array.isArray(inner) ? inner.flatMap(textsOf) : []
}

function alternativeNames(certificate: pkijs.Certificate): string[] {
  const extension = certificate.extensions?.find((item) => item.extnID === SUBJECT_ALT_NAME)
  if (!extension) return []
  const view = extension.extnValue.valueBlock.valueHexView
  const parsed = asn1js.fromBER(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer)
  const entries = parsed.offset === -1 ? [] : ((parsed.result as { valueBlock?: { value?: unknown } }).valueBlock?.value ?? [])
  if (!Array.isArray(entries)) return []
  return entries.filter((entry: asn1js.BaseBlock) => entry.idBlock.tagClass === CONTEXT_SPECIFIC && entry.idBlock.tagNumber === OTHER_NAME).flatMap(textsOf)
}

export function certificateCedula(certificate: pkijs.Certificate): string | null {
  const subject = nameEntries(certificate.subject).find(([key]) => key === "serialNumber")?.[1] ?? []
  for (const text of [...subject, ...alternativeNames(certificate)]) {
    const found = cedulaIn(text)
    if (found !== null) return found
  }
  return null
}
