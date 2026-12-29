import { activeCareerId, resolveCareerScope } from "../academic/careerScope"
import { requireSession } from "../auth/requireSession"
import type { AppSession } from "../auth/types"
import { importTemplate, type TemplateSelect } from "../excel/importTemplate"
import { importKey, phpLength, PhpMap } from "../excel/importKeys"
import { importRows, importSession, spreadsheetUpload, type CheckedRow, type ImportResult } from "../excel/importRequest"
import type { ImportRow } from "../excel/spreadsheetReader"
import { xlsxDownload } from "../excel/workbook"
import type { PhpArray } from "../http/input"
import { forbidden, apiJson } from "../http/responses"
import { importedTeacherSchema, importedUserSchema, NAME_SUBJECTS, nameColumnMessages } from "@silabos/shared/schemas/people"
import { validateSchema } from "../http/schemaValidation"
import {
  collapseName,
  fullName,
  isValidNamePart,
  NAME_MAX_LENGTH,
  ROLE_COORDINATOR,
  ROLE_LABELS,
} from "./accountRules"
import { createCareerTeacher, createManagedUser, teacherBlockedReason } from "./accounts"
import { careerExists, isAdministrator, perform, uniqueEmail, uniqueIdNumber, type IdentityWriteDeps } from "./accountWrites"

const PERSON_COLUMNS = { nombres: "Nombres", apellidos: "Apellidos" }

export const TEACHER_COLUMNS = { ...PERSON_COLUMNS, cedula: "Cédula", correo: "Correo" }

export const USER_COLUMNS = { ...PERSON_COLUMNS, cedula: "Cédula", correo: "Correo", rol: "Rol", carrera: "Carrera" }

const CEDULA_NOTE = "Cédula: los 10 dígitos, sin guiones ni espacios; no puede repetirse."

const PERSON_NOTES = [
  "Una fila por persona; no deje filas vacías entre registros.",
  "Nombres y apellidos son obligatorios: escriba todos los nombres en «Nombres» y todos los apellidos en «Apellidos».",
  "Use solo letras, espacios, apóstrofo o guion, sin abreviaturas.",
]

const TEACHER_NOTES = [
  "Una fila por docente; no deje filas vacías entre registros.",
  "Todas las columnas son obligatorias: nombres, apellidos, correo y cédula.",
  "Escriba todos los nombres en «Nombres» y todos los apellidos en «Apellidos», solo con letras, espacios, apóstrofo o guion.",
  "Correo: use el correo institucional; si la cuenta ya existe, se incorpora a su carrera sin cambiar su nombre ni su cédula.",
  CEDULA_NOTE,
]

const USER_NOTES = [
  ...PERSON_NOTES,
  "Correo: use el correo institucional; no puede repetirse.",
  CEDULA_NOTE,
  "Todas las columnas son obligatorias, salvo Carrera para Administrador y Bibliotecario.",
  "Rol: elija una opción de la lista.",
  "Carrera: elija una de la lista para Coordinador y Docente; déjela vacía para Administrador y Bibliotecario.",
]

export type IdentityImportStore = {
  activeCareers(): Promise<{ id: string; name: string; code: string; label: string }[]>
  templateCareerLabels(): Promise<string[]>
}

export type IdentityImportDeps = IdentityWriteDeps & { store: IdentityImportStore; now: () => number; maxPostSize?: number }

function teacherCareer(session: AppSession, deps: IdentityImportDeps, requestedCareerId: string | null): Promise<string | Response> {
  return resolveCareerScope(session, requestedCareerId, activeCareerId((careerId) => deps.accounts.activeCareer(careerId)))
}

function compose(values: Record<string, string>): [Record<string, string>, string[]] {
  const errors: string[] = []
  for (const key of Object.keys(PERSON_COLUMNS)) {
    const messages = nameColumnMessages(NAME_SUBJECTS[key as keyof typeof NAME_SUBJECTS])
    const value = collapseName(values[key] ?? "")
    if (value === "") errors.push(messages.required)
    else if (phpLength(value) > NAME_MAX_LENGTH) errors.push(messages.max)
    else if (!isValidNamePart(value)) errors.push(messages.regex)
  }
  const rest = Object.fromEntries(Object.entries(values).filter(([key]) => !(key in PERSON_COLUMNS)))
  return [{ nombre: fullName(values.nombres ?? "", values.apellidos ?? ""), ...rest }, errors]
}

function messagesOf(errors: Record<string, string[]>): string[] {
  return Object.values(errors).flat()
}

function unique(errors: string[]): string[] {
  return [...new Set(errors)]
}

function idNumberText(value: string | undefined): string {
  const text = (value ?? "").replace(/\s+/g, "")
  return /^\d{9}$/.test(text) ? `0${text}` : text
}

function seenIdNumber(seen: PhpMap<number>, idNumber: string, line: number, errors: string[]): void {
  if (idNumber === "") return
  if (seen.has(idNumber)) errors.push(`La cédula se repite en la fila ${seen.get(idNumber)}.`)
  if (!seen.has(idNumber)) seen.set(idNumber, line)
}

function seenCheck(seen: PhpMap<number>, email: string, line: number, errors: string[]): void {
  if (seen.has(email)) errors.push(`El correo se repite en la fila ${seen.get(email)}.`)
  if (!seen.has(email)) seen.set(email, line)
}

async function templateResponse(headers: string[], selects: TemplateSelect[], notes: string[], filename: string, deps: IdentityImportDeps): Promise<Response> {
  return xlsxDownload(await importTemplate(headers, selects, notes, { now: deps.now() }), filename)
}

export async function teacherImportTemplate(request: Request, deps: IdentityImportDeps, requestedCareerId: string | null = null): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const careerId = await teacherCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return careerId
  return templateResponse(Object.values(TEACHER_COLUMNS), [], TEACHER_NOTES, "plantilla-docentes.xlsx", deps)
}

export async function userImportTemplate(request: Request, deps: IdentityImportDeps): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  if (!isAdministrator(session)) return forbidden()
  const keys = Object.keys(USER_COLUMNS)
  return templateResponse(
    Object.values(USER_COLUMNS),
    [
      { column: keys.indexOf("rol"), options: Object.values(ROLE_LABELS) },
      { column: keys.indexOf("carrera"), options: await deps.store.templateCareerLabels() },
    ],
    USER_NOTES,
    "plantilla-usuarios.xlsx",
    deps,
  )
}

type Checked = { checked: CheckedRow[]; payloads: PhpArray[] }

async function checkTeachers(rows: ImportRow[], deps: IdentityImportDeps): Promise<Checked> {
  const seen = new PhpMap<number>()
  const seenIds = new PhpMap<number>()
  const checked: CheckedRow[] = []
  const payloads: PhpArray[] = []
  for (const row of rows) {
    const [values, nameErrors] = compose(row.values)
    const email = values.correo.toLowerCase()
    const cedula = idNumberText(values.cedula)
    const payload: PhpArray = { nombre: values.nombre, correo_electronico: email, cedula }
    const ownedByOther = async (value: string) => ((await deps.accounts.idNumberOwnerEmail(value)) ?? email) === email
    const validation = (await validateSchema(importedTeacherSchema(ownedByOther), payload)).errors ?? {}
    const blocked = await deps.accounts.direct(async (tx) => teacherBlockedReason(await tx.lockAccountByEmail(email)))
    const errors = [...nameErrors, ...messagesOf(validation), ...(blocked === null ? [] : [blocked])]
    seenCheck(seen, email, row.line, errors)
    seenIdNumber(seenIds, cedula, row.line, errors)
    checked.push({ line: row.line, values, errors: unique(errors) })
    payloads.push(payload)
  }
  return { checked, payloads }
}

type CareerLookup = { ids: PhpMap<string>; repeatedCodes: PhpMap<string[]> }

async function careerLookup(deps: IdentityImportDeps): Promise<CareerLookup> {
  const active = await deps.store.activeCareers()
  const codesByName = new PhpMap<string[]>()
  for (const career of active) codesByName.set(importKey(career.name), [...(codesByName.get(importKey(career.name)) ?? []), career.code])
  const ids = new PhpMap<string>()
  const repeatedCodes = new PhpMap<string[]>()
  for (const career of active) {
    const name = importKey(career.name)
    const codes = codesByName.get(name) ?? []
    if (importKey(career.label) !== name) ids.set(importKey(career.label), career.id)
    ids.set(importKey(career.code), career.id)
    if (codes.length > 1) repeatedCodes.set(name, codes)
    else ids.set(name, career.id)
  }
  return { ids, repeatedCodes }
}

function unknownCareerMessage(career: string, { repeatedCodes }: CareerLookup): string {
  const codes = repeatedCodes.get(importKey(career))
  if (codes === undefined) return `La carrera «${career}» no existe o está inactiva. Elija una de la lista de la plantilla.`
  return `Hay varias carreras con el nombre «${career}». Escriba el código de la que corresponda: ${codes.map((code) => `«${code}»`).join(" o ")}.`
}

const NO_ACCOUNT_YET = "00000000-0000-0000-0000-000000000000"

async function coordinatorProblem(careerId: string, line: number, seen: Map<string, number>, deps: IdentityImportDeps): Promise<string | null> {
  const holder = await deps.accounts.direct((tx) => tx.lockCurrentCoordinator(careerId, NO_ACCOUNT_YET))
  if (holder !== null) return `La carrera ya tiene como coordinador a ${holder.userName}. El reemplazo se realiza en «Usuarios y roles».`
  const previous = seen.get(careerId)
  if (previous !== undefined) return `La carrera ya tiene un coordinador en la fila ${previous}.`
  seen.set(careerId, line)
  return null
}

async function checkUsers(rows: ImportRow[], deps: IdentityImportDeps): Promise<Checked> {
  const careers = await careerLookup(deps)
  const roles = new PhpMap<string>()
  for (const [code, label] of Object.entries(ROLE_LABELS)) {
    roles.set(importKey(label), code)
    roles.set(importKey(code), code)
  }
  const seen = new PhpMap<number>()
  const seenIds = new PhpMap<number>()
  const coordinated = new Map<string, number>()
  const checked: CheckedRow[] = []
  const payloads: PhpArray[] = []
  for (const row of rows) {
    const [values, nameErrors] = compose(row.values)
    const email = values.correo.toLowerCase()
    const cedula = idNumberText(values.cedula)
    const payload: PhpArray = {
      nombre: values.nombre,
      correo_electronico: email,
      cedula,
      role_code: roles.get(importKey(values.rol)) ?? values.rol,
      career_id: values.carrera === "" ? null : (careers.ids.get(importKey(values.carrera)) ?? values.carrera),
    }
    const schema = importedUserSchema({ roleCode: payload.role_code, unique: uniqueEmail(deps, null), uniqueCedula: uniqueIdNumber(deps, null), careerExists: careerExists(deps) })
    const validation = (await validateSchema(schema, payload)).errors ?? {}
    if (validation.career_id !== undefined && importKey(values.carrera) !== "") validation.career_id = [unknownCareerMessage(values.carrera, careers)]
    const errors = [...nameErrors, ...messagesOf(validation)]
    if (payload.role_code === ROLE_COORDINATOR && validation.career_id === undefined) {
      const problem = await coordinatorProblem(payload.career_id as string, row.line, coordinated, deps)
      if (problem !== null) errors.push(problem)
    }
    seenCheck(seen, email, row.line, errors)
    seenIdNumber(seenIds, cedula, row.line, errors)
    checked.push({ line: row.line, values, errors: unique(errors) })
    payloads.push(payload)
  }
  return { checked, payloads }
}

async function setIdNumberByEmail(ctx: { tx: { lockAccountByEmail(email: string): Promise<{ id: string } | null>; setIdNumber(id: string, idNumber: string | null): Promise<void> } }, email: string, idNumber: string): Promise<void> {
  const account = await ctx.tx.lockAccountByEmail(email)
  if (account !== null) await ctx.tx.setIdNumber(account.id, idNumber)
}

export async function importTeachers(request: Request, deps: IdentityImportDeps, requestedCareerId: string | null = null): Promise<Response> {
  const ready = await importSession(request, deps, 10)
  if (ready instanceof Response) return ready
  const { session, original, finish } = ready
  const careerId = await teacherCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return finish(careerId)
  const upload = await spreadsheetUpload(request)
  if (upload instanceof Response) return finish(upload)
  const rows = importRows(upload.file, TEACHER_COLUMNS)
  if (rows instanceof Response) return finish(rows)
  const result = await checkTeachers(rows, deps)
  const { checked, payloads } = result
  const valid = checked.every((row) => row.errors.length === 0)
  if (!upload.confirm || !valid) return finish(apiJson({ rows: checked, valid, created: 0 } satisfies ImportResult))
  const outcome = await perform(deps, original, session, async (ctx) => {
    let created = 0
    for (const payload of payloads) {
      const result = await createCareerTeacher(ctx, { name: payload.nombre as string, email: payload.correo_electronico as string }, careerId)
      if (result.created) await setIdNumberByEmail(ctx, payload.correo_electronico as string, payload.cedula as string)
      created++
    }
    return created
  })
  if (outcome instanceof Response) return finish(outcome)
  return finish(apiJson({ rows: checked, valid, created: outcome.value } satisfies ImportResult))
}

export async function importUsers(request: Request, deps: IdentityImportDeps): Promise<Response> {
  const ready = await importSession(request, deps, 10)
  if (ready instanceof Response) return ready
  const { session, original, finish } = ready
  if (!isAdministrator(session)) return finish(forbidden())
  const upload = await spreadsheetUpload(request)
  if (upload instanceof Response) return finish(upload)
  const rows = importRows(upload.file, USER_COLUMNS)
  if (rows instanceof Response) return finish(rows)
  const result = await checkUsers(rows, deps)
  const { checked, payloads } = result
  const valid = checked.every((row) => row.errors.length === 0)
  if (!upload.confirm || !valid) return finish(apiJson({ rows: checked, valid, created: 0 } satisfies ImportResult))
  const outcome = await perform(deps, original, session, async (ctx) => {
    let created = 0
    for (const payload of payloads) {
      const account = await createManagedUser(ctx, {
        name: payload.nombre as string,
        email: payload.correo_electronico as string,
        roleCode: payload.role_code as string,
        careerId: payload.career_id === null ? null : (payload.career_id as string),
        replaceCoordinator: false,
      })
      await ctx.tx.setIdNumber(account.id, payload.cedula as string)
      created++
    }
    return created
  })
  if (outcome instanceof Response) return finish(outcome)
  return finish(apiJson({ rows: checked, valid, created: outcome.value } satisfies ImportResult))
}
