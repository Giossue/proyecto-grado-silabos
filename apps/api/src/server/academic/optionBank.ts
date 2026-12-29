import { randomUUID } from "node:crypto"
import { OPTION_ENTRY_OPTIONS_MAX, OPTION_NAME_MAX, OPTION_TEXT_MAX, optionTargets, withKnownSubjects, withKnownTargets, type NamedOptionEntry, type OptionSubject, type OptionTarget, type OptionTargetSection } from "@silabos/shared/lib/optionBank"
import { requireSession } from "../auth/requireSession"
import type { AppSession, BridgeDeps } from "../auth/types"
import { careerProfileLockReason } from "../configuration/subjectProfile"
import type { TemplateDefinition } from "../configuration/templateRuntime"
import { normalizeFieldDocument } from "../configuration/templateRuntime"
import type { TemplateSection } from "../configuration/templatePresentation"
import { changedMeanwhile, editedVersion, versionOf } from "../http/contentVersion"
import { requestInput, type PhpArray } from "../http/input"
import { apiJson, jsonError, validationError } from "../http/responses"
import { routeAllows, unmatchedRoute } from "../http/router"
import type { TemplateStore } from "../shared/templateStore"
import { settle } from "../syllabus/reviewDecisions"
import { activeCareerId, resolveCareerScope } from "./careerScope"

export const OPTIONS_REQUIRED = "Escriba al menos una opción."
export const OPTION_TOO_LONG = `Cada opción admite hasta ${OPTION_TEXT_MAX} caracteres.`
export const OPTIONS_TOO_MANY = `Escriba hasta ${OPTION_ENTRY_OPTIONS_MAX} opciones.`
export const OPTION_NAME_REQUIRED = "Escriba el nombre del grupo."
export const OPTION_NAME_TOO_LONG = `El nombre admite hasta ${OPTION_NAME_MAX} caracteres.`
export const OPTION_TARGET_UNKNOWN = "Uno de los campos marcados ya no está en la plantilla. Vuelva a marcarlos."
export const OPTION_CYCLE_UNKNOWN = "Uno de los ciclos ya no está en la malla. Vuelva a elegirlos."
export const OPTION_SUBJECT_UNKNOWN = "Una de las materias ya no está en la malla. Vuelva a elegirlas."

const MAX_ENTRIES = 500

export type OptionBankInput = { name: string | null; options: string[]; targets: string[]; cycles: number[]; subjects: string[] }

export interface OptionBankStore {
  careerActive(careerId: string): Promise<boolean>
  forCareer(careerId: string): Promise<NamedOptionEntry[]>
  subjects(careerId: string): Promise<OptionSubject[]>
  optionCareer(optionId: string): Promise<string | null>
  insert(optionId: string, careerId: string, input: OptionBankInput): Promise<NamedOptionEntry>
  update(optionId: string, input: OptionBankInput, edited: string | null): Promise<NamedOptionEntry | "changed" | null>
  remove(optionId: string): Promise<void>
}

export type OptionBankDeps = {
  bridge: BridgeDeps
  store: OptionBankStore
  templates: TemplateStore
  careerBlock: (careerId: string) => Promise<string | null>
  newId?: () => string
}

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function fieldContent(content: unknown, definition: TemplateDefinition): unknown {
  try {
    return normalizeFieldDocument(content, definition)
  } catch {
    return content
  }
}

export function templateOptionTargets(definition: TemplateDefinition, sections: readonly TemplateSection[]): OptionTarget[] {
  const shaped: OptionTargetSection[] = sections.map((section) => ({
    title: section.title,
    fields: section.blocks.flatMap((block) =>
      block.fields.map((field) => ({ key: field.key, label: field.label, quien_llena: field.responsible, content: fieldContent(field.content, definition) })),
    ),
  }))
  return optionTargets(shaped)
}

async function currentTargets(templates: TemplateStore): Promise<OptionTarget[]> {
  const template = await templates.template()
  return template === null ? [] : templateOptionTargets(template.definition, template.sections)
}

const presented = (entry: NamedOptionEntry): NamedOptionEntry => ({ id: entry.id, name: entry.name, options: entry.options, targets: entry.targets, cycles: entry.cycles, subjects: entry.subjects })

export const optionVersion = (entry: NamedOptionEntry): string => versionOf(presented(entry))

const saved = (entry: NamedOptionEntry) => ({ ...presented(entry), version: optionVersion(entry) })

type Scoped = { session: AppSession; careerId: string }

async function scoped(request: Request, deps: OptionBankDeps, requestedCareerId: string | null): Promise<Scoped | Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const careerId = await resolveCareerScope(session, requestedCareerId, activeCareerId((id) => deps.store.careerActive(id)), () => jsonError(403, ""))
  if (careerId instanceof Response) return careerId
  return { session, careerId }
}

async function unlocked({ session, careerId }: Scoped, deps: OptionBankDeps): Promise<Response | null> {
  const reason = await careerProfileLockReason(session, careerId, deps.careerBlock)
  return reason === null ? null : validationError({ process: [reason] })
}

const listOf = (value: unknown): unknown[] | null => (Array.isArray(value) ? value : typeof value === "object" && value !== null ? Object.values(value) : null)

const cycleOf = (value: unknown): number | null => {
  const number = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN
  return Number.isInteger(number) ? number : null
}

async function validated(input: PhpArray, templates: TemplateStore, subjects: () => Promise<OptionSubject[]>): Promise<OptionBankInput | Response> {
  const errors: Record<string, string[]> = {}
  const name = typeof input.name === "string" ? input.name.trim() : ""
  if (name === "") errors.name = [OPTION_NAME_REQUIRED]
  else if ([...name].length > OPTION_NAME_MAX) errors.name = [OPTION_NAME_TOO_LONG]
  const options = [...new Set((listOf(input.options) ?? []).map((option) => (typeof option === "string" ? option.trim() : "")).filter((option) => option !== ""))]
  if (options.some((option) => [...option].length > OPTION_TEXT_MAX)) errors.options = [OPTION_TOO_LONG]
  else if (options.length === 0) errors.options = [OPTIONS_REQUIRED]
  else if (options.length > OPTION_ENTRY_OPTIONS_MAX) errors.options = [OPTIONS_TOO_MANY]
  const sent = listOf(input.targets)
  const targets = sent === null ? [] : [...new Set(sent.filter((target): target is string => typeof target === "string").map((target) => target.trim()))]
  if (sent !== null && sent.length > 0) {
    const known = new Set((await currentTargets(templates)).map((target) => target.id))
    if (sent.some((target) => typeof target !== "string") || targets.some((target) => !known.has(target))) errors.targets = [OPTION_TARGET_UNKNOWN]
  }
  const sentCycles = (listOf(input.cycles) ?? []).map(cycleOf)
  const cycles = [...new Set(sentCycles.filter((cycle): cycle is number => cycle !== null))].sort((a, b) => a - b)
  const sentSubjects = (listOf(input.subjects) ?? []).map((id) => (typeof id === "string" ? id.trim() : null))
  const chosen = [...new Set(sentSubjects.filter((id): id is string => id !== null))]
  if (sentCycles.length > 0 || sentSubjects.length > 0) {
    const known = await subjects()
    const knownCycles = new Set(known.map((subject) => subject.cycle))
    if (sentCycles.some((cycle) => cycle === null || !knownCycles.has(cycle))) errors.cycles = [OPTION_CYCLE_UNKNOWN]
    const knownIds = new Set(known.map((subject) => subject.id))
    if (sentSubjects.some((id) => id === null || !knownIds.has(id))) errors.subjects = [OPTION_SUBJECT_UNKNOWN]
  }
  return Object.keys(errors).length > 0 ? validationError(errors) : { name, options, targets, cycles, subjects: chosen }
}

async function ownOption(optionId: string, careerId: string, deps: OptionBankDeps): Promise<Response | null> {
  if (!UUID.test(optionId)) return jsonError(404, "")
  const owner = await deps.store.optionCareer(optionId)
  return owner === null || owner !== careerId ? jsonError(404, "") : null
}

export async function showOptionBank(request: Request, deps: OptionBankDeps, requestedCareerId: string | null = null): Promise<Response> {
  const scope = await scoped(request, deps, requestedCareerId)
  if (scope instanceof Response) return scope
  const [entries, targets, subjects] = await Promise.all([deps.store.forCareer(scope.careerId), currentTargets(deps.templates), deps.store.subjects(scope.careerId)])
  const knownTargets = new Set(targets.map((target) => target.id))
  const knownSubjects = new Set(subjects.map((subject) => subject.id))
  const lost = new Map(entries.map((entry) => [entry.id, { lost_targets: entry.targets.filter((id) => !knownTargets.has(id)).length, lost_subjects: entry.subjects.filter((id) => !knownSubjects.has(id)).length, version: optionVersion(entry) }]))
  return apiJson({ entries: withKnownSubjects(withKnownTargets(entries, targets), subjects).map((entry) => ({ ...presented(entry), ...lost.get(entry.id) })), targets, subjects })
}

export async function storeOptionBankEntry(request: Request, deps: OptionBankDeps, requestedCareerId: string | null = null): Promise<Response> {
  const original = request.clone()
  const scope = await scoped(request.clone(), deps, requestedCareerId)
  if (scope instanceof Response) return scope
  const locked = await unlocked(scope, deps)
  if (locked !== null) return locked
  const input = await validated(await requestInput(request), deps.templates, () => deps.store.subjects(scope.careerId))
  if (input instanceof Response) return input
  if ((await deps.store.forCareer(scope.careerId)).length >= MAX_ENTRIES) return validationError({ options: [`La carrera ya tiene ${MAX_ENTRIES} grupos de opciones. Elimine alguno para agregar otro.`] })
  return settle(original, deps, async () => {
    const entry = await deps.store.insert((deps.newId ?? randomUUID)(), scope.careerId, input)
    return apiJson({ message: "Opciones agregadas.", entry: saved(entry) })
  })
}

export async function updateOptionBankEntry(request: Request, optionId: string, deps: OptionBankDeps, requestedCareerId: string | null = null): Promise<Response> {
  const original = request.clone()
  const scope = await scoped(request.clone(), deps, requestedCareerId)
  if (scope instanceof Response) return scope
  const missing = await ownOption(optionId, scope.careerId, deps)
  if (missing !== null) return missing
  const locked = await unlocked(scope, deps)
  if (locked !== null) return locked
  const sent = await requestInput(request)
  const input = await validated(sent, deps.templates, () => deps.store.subjects(scope.careerId))
  if (input instanceof Response) return input
  return settle(original, deps, async () => {
    const entry = await deps.store.update(optionId, input, editedVersion(sent))
    if (entry === "changed") return changedMeanwhile("Este grupo de opciones")
    return entry === null ? jsonError(404, "") : apiJson({ message: "Opciones guardadas.", entry: saved(entry) })
  })
}

export async function destroyOptionBankEntry(request: Request, optionId: string, deps: OptionBankDeps, requestedCareerId: string | null = null): Promise<Response> {
  const original = request.clone()
  const scope = await scoped(request, deps, requestedCareerId)
  if (scope instanceof Response) return scope
  const missing = await ownOption(optionId, scope.careerId, deps)
  if (missing !== null) return missing
  const locked = await unlocked(scope, deps)
  if (locked !== null) return locked
  return settle(original, deps, async () => {
    await deps.store.remove(optionId)
    return apiJson({ message: "Opciones eliminadas." })
  })
}
