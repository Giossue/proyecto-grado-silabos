import { isPhpArray, list, phpString, record, type PhpRecord } from "../configuration/phpValues"
import { resolveVariables } from "../configuration/templatePresentation"
import { officialDefinition } from "../configuration/officialTemplate"
import { resolveDocument, trustedDefinition, type TemplateDefinition } from "../configuration/templateRuntime"
import { documentFromLegacyMapping } from "../configuration/templateStyle"
import { historicalFieldDocument } from "../documents/historicalFieldDocument"

export const SIGNATURE_ORDER = ["docente", "biblioteca", "coordinacion"]

const SIGNATURE_ROLES: Record<string, string> = { docente: "Docente", coordinacion: "Coordinación", biblioteca: "Biblioteca" }
const SIGNING_ACTIONS: Record<string, string> = { docente: "envio_docente", coordinacion: "aprobacion_coordinacion", biblioteca: "aprobacion_biblioteca" }

export type SignatureRecord = { role: string; name: string; signedAt: number; certificateName: string; serial: string; issuer: string; revisionNumber?: number }

export function snapshotDefinition(snapshot: PhpRecord): TemplateDefinition {
  if (isPhpArray(snapshot.template_definition)) return trustedDefinition(record(snapshot.template_definition))
  const official = officialDefinition()
  const mapping = isPhpArray(snapshot.document_mapping) ? record(snapshot.document_mapping) : null
  return trustedDefinition({ ...official, document: documentFromLegacyMapping(official.document, mapping) })
}

export function historicalDocument(field: PhpRecord): PhpRecord {
  return historicalFieldDocument(field)
}

function responsibleOf(field: PhpRecord): unknown {
  if (field.quien_llena !== undefined && field.quien_llena !== null) return field.quien_llena
  if (field.type === "automatico" || field.type === "fijo") return "institucional"
  return field.type === "ficha" ? "coordinacion" : "docente"
}

function sectionFields(section: PhpRecord): unknown[] {
  if (section.fields !== undefined && section.fields !== null) return list(section.fields)
  return list(section.blocks ?? []).flatMap((block) => list(record(block).fields ?? []))
}

const OPEN = "\u{F0001}"
const CLOSE = "\u{F0002}"
const TAGGED = /(\u{F0001}[^\u{F0002}]*\u{F0002})/u
const TAGS = /[\u{F0001}\u{F0002}]/gu
const MALLA_MARK = { type: "origin", attrs: { source: "malla" } }
const NOT_MALLA = ["identification.teacher_campus", "identification.teacher_corequisites", "identification.teacher", "identification.email", "identification.formation"]

function mallaVariables(definition: TemplateDefinition): Set<string> {
  return new Set(
    Object.entries(definition.variables ?? {})
      .filter(([, variable]) => phpString(variable.source).startsWith("identification.") && !NOT_MALLA.includes(phpString(variable.source)))
      .map(([key]) => key),
  )
}

function tagged(value: string): string {
  return value
    .split("\n")
    .map((line) => (line === "" ? line : line.replace(/^(\p{Nd}+\.\s+)?([\s\S]*)$/u, `$1${OPEN}$2${CLOSE}`)))
    .join("\n")
}

function mapText(node: unknown, visit: (text: PhpRecord) => PhpRecord[]): unknown {
  if (!isPhpArray(node) || Array.isArray(node)) return node
  const current = record(node)
  if (current.type === "text") return visit(current)
  if (!isPhpArray(current.content)) return current
  return { ...current, content: list(current.content).flatMap((child) => (isPhpArray(child) && record(child).type === "text" ? visit(record(child)) : [mapText(child, visit)])) }
}

function withoutTags(node: unknown): unknown {
  return mapText(node, (text) => [{ ...text, text: phpString(text.text).replace(TAGS, "") }])
}

function originMarks(node: unknown): unknown {
  return mapText(node, (text) =>
    !phpString(text.text).includes(OPEN)
      ? [text]
      : phpString(text.text)
      .split(TAGGED)
      .filter((part) => part !== "")
      .map((part) => {
        const malla = part.startsWith(OPEN)
        const marks = list(text.marks ?? [])
        return { ...text, text: part.replace(TAGS, ""), marks: malla ? [...marks, MALLA_MARK] : marks }
      }),
  )
}

export function documentWithOrigins(document: PhpRecord, variables: Record<string, string>, definition: TemplateDefinition): PhpRecord {
  const plain = resolveDocument(document, variables, definition)
  const malla = mallaVariables(definition)
  const marked = resolveDocument(document, Object.fromEntries(Object.entries(variables).map(([key, value]) => [key, malla.has(key) && value !== "" ? tagged(value) : value])), definition)
  return JSON.stringify(withoutTags(marked)) === JSON.stringify(plain) ? (originMarks(marked) as PhpRecord) : plain
}

export function presentSnapshot(snapshot: PhpRecord, options: { origins?: boolean } = {}): PhpRecord {
  const definition = snapshotDefinition(snapshot)
  const ownVariables = isPhpArray(snapshot.template_variables) ? (record(snapshot.template_variables) as Record<string, string>) : {}
  const variables = { ...resolveVariables(definition, snapshot), ...ownVariables }
  if (snapshot.sections === undefined || snapshot.sections === null) return snapshot
  const sections = list(snapshot.sections).map((raw) => {
    const section = record(raw)
    const fields = sectionFields(section).map((item) => {
      const field = record(item)
      const document = historicalDocument(field)
      return {
        id: field.definition_id ?? field.id ?? field.key ?? null,
        definition_id: field.definition_id ?? null,
        key: field.key ?? null,
        label: field.label ?? "",
        quien_llena: responsibleOf(field),
        teacher_editable: false,
        required: false,
        value: document,
        document: options.origins ? documentWithOrigins(document, variables, definition) : resolveDocument(document, variables, definition),
        ...(field.label_in_document === false ? { label_in_document: false } : {}),
      }
    })
    return { ...section, id: section.id ?? section.key ?? null, orientation: section.orientation ?? "portrait", fields }
  })
  return { ...snapshot, sections }
}

export function signingStatement(syllabusId: string, role: string, fingerprint: string): string {
  return `silabos-ueb|silabo:${syllabusId}|accion:${SIGNING_ACTIONS[role]}|huella:${fingerprint}`
}

const GUAYAQUIL_OFFSET = -5 * 3600

function guayaquil(seconds: number): { date: string; time: string } {
  const shifted = new Date((seconds + GUAYAQUIL_OFFSET) * 1000)
  const pad = (value: number) => String(value).padStart(2, "0")
  return {
    date: `${pad(shifted.getUTCDate())}-${pad(shifted.getUTCMonth() + 1)}-${shifted.getUTCFullYear()}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  }
}

export function guayaquilDate(seconds: number): string {
  return guayaquil(seconds).date
}

/** AAAA-MM-DD de un día que existe en el calendario. */
export function calendarDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null
}

/** Fuente de la variable que imprime la fecha de entrega que elige el docente. */
export const DELIVERY_DATE_SOURCE = "approval.submitted_on"

function usesVariable(node: unknown, ids: ReadonlySet<string>): boolean {
  if (node === null || typeof node !== "object") return false
  const current = node as { type?: unknown; attrs?: { id?: unknown } | null; content?: unknown }
  if (current.type === "variable" && ids.has(String(current.attrs?.id ?? ""))) return true
  return Array.isArray(current.content) && current.content.some((child) => usesVariable(child, ids))
}

/** La sección donde la plantilla imprime la fecha de entrega; ahí la elige el docente. Sin ella, la fecha no se pide. */
export function deliveryDateSection(template: { definition: TemplateDefinition; sections: { id: string; blocks: { fields: { content: unknown }[] }[] }[] }): string | null {
  const ids = new Set(Object.entries(template.definition.variables ?? {}).filter(([, variable]) => phpString(variable.source) === DELIVERY_DATE_SOURCE).map(([key]) => key))
  if (ids.size === 0) return null
  return template.sections.find((section) => section.blocks.some((block) => block.fields.some((field) => usesVariable(field.content, ids))))?.id ?? null
}

/** Una fecha elegida en el calendario (AAAA-MM-DD) con el formato del documento (DD-MM-AAAA). */
export function chosenDate(iso: unknown): string | null {
  const match = typeof iso === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null
  return match === null ? null : `${match[3]}-${match[2]}-${match[1]}`
}

function stamp(signature: SignatureRecord): string {
  const match = /(?:^|,\s*)CN=([^,]+)/.exec(signature.issuer)
  const issuer = match ? phpTrimmed(match[1]) : signature.issuer
  const { date, time } = guayaquil(signature.signedAt)
  const revision = signature.revisionNumber === undefined ? "" : ` · revisión ${signature.revisionNumber}`
  return `\n\nFirmado electrónicamente por ${signature.certificateName} · ${SIGNATURE_ROLES[signature.role]}${revision} · ${date} ${time} · certificado N.º ${signature.serial} · ${issuer}`
}

function phpTrimmed(value: string): string {
  return value.replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, "")
}

export type SignedFacts = {
  submittedAt: number
  coordination: { reviewer: string; at: number; reviewDate?: string | null } | null
  approval: { approver: string; at: number } | null
  verification: { verifier: string; at: number } | null
  signatures: SignatureRecord[]
}

export function signedDocumentVariables(snapshot: PhpRecord, facts: SignedFacts): Record<string, unknown> {
  const definition = snapshotDefinition(snapshot)
  const own = isPhpArray(snapshot.template_variables) ? record(snapshot.template_variables) : {}
  const dates: Record<string, string> = { submitted_on: chosenDate(snapshot.delivery_date) ?? guayaquilDate(facts.submittedAt) }
  const coordinator = facts.coordination?.reviewer ?? facts.approval?.approver ?? null
  const approvedOn = facts.coordination !== null ? facts.coordination.at : (facts.approval?.at ?? null)
  if (coordinator !== null && approvedOn !== null) {
    dates.coordinator = coordinator
    dates.approved_on = chosenDate(facts.coordination?.reviewDate) ?? guayaquilDate(approvedOn)
  }
  const librarian = facts.verification?.verifier ?? facts.approval?.approver ?? null
  const verifiedOn = facts.verification !== null ? facts.verification.at : (facts.approval?.at ?? null)
  if (librarian !== null && verifiedOn !== null) {
    dates.librarian = librarian
    dates.verified_on = guayaquilDate(verifiedOn)
  }
  const approvalValues = resolveVariables(definition, { approval: dates })
  const approval: Record<string, string> = {}
  const signatures: Record<string, string> = {}
  const stamps: Record<string, string> = {}
  for (const signature of facts.signatures) stamps[signature.role] = stamp(signature)
  for (const [key, variable] of Object.entries(definition.variables)) {
    const source = phpString(variable.source)
    if (source.startsWith("approval.") && approvalValues[key] !== "") approval[key] = approvalValues[key]
    if (source.startsWith("signature.") && stamps[source.slice("signature.".length)] !== undefined) signatures[key] = stamps[source.slice("signature.".length)]
  }
  return { ...own, ...approval, ...signatures }
}
