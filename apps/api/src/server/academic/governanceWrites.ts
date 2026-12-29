import { deleteGovernanceRecord, type AcademicDeletionDeps } from "./deletions"
import { HttpFailure } from "../http/failures"
import { MODELS } from "../http/models"
import { createHash } from "node:crypto"
import { requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { FACULTY_LOGO, isUploadedFile, logoErrors } from "../files/logos"
import { fitPng, PngError } from "../files/png"
import { requestBody, postMaxSize, postTooLarge, spoofedMethod, type UploadedFile } from "../files/uploads"
import { requestInput, type PhpArray, type PhpValue } from "../http/input"
import { storageWriter, type StorageWriter } from "../http/storageWriter"
import { uuid7 } from "../http/uuid7"
import { forbidden, apiJson, validationError } from "../http/responses"
import { careerSchema, facultySchema, periodSchema, statusSchema } from "@silabos/shared/schemas/academic"
import { mergeErrors, validateSchema } from "../http/schemaValidation"
import { GenerationRejected, requestBoolean } from "../syllabus/inProgressWorkHelpers"
import { Missing, Rejected, settle } from "../syllabus/reviewDecisions"
import { plainDateOf } from "@silabos/shared/lib/phpDates"
import { CONVOCATION_LOCK_REASON } from "./structure"
import type { StoredObjectInput } from "./supportDocumentWrites"
import { unmatchedRoute } from "../http/router"
import { pathName, stampOf } from "../documents/slug"

export type StoredLogo = { id: string; disk: string; path: string }
export type FacultyRow = { id: string; name: string; logo: StoredLogo | null }
export type CareerRow = { id: string; facultyId: string; code: string; name: string }
export type PeriodRow = { id: string; code: string; startsOn: string; endsOn: string }
export type CareerData = { facultyId: string; code: string; name: string }
export type PeriodData = { code: string; startsOn: string; endsOn: string }
export type FacultyData = { name: string }
export type GovernanceFiles = { storage: StorageWriter; newObjectId: () => string }

export interface GovernanceWriteTx {
  createCareer(data: CareerData): Promise<string>
  openCareerInProcess(careerId: string): Promise<void>
  createPeriod(data: PeriodData): Promise<string>
  createFaculty(data: FacultyData): Promise<string>
  insertObject(row: StoredObjectInput): Promise<void>
  deleteObject(id: string): Promise<void>
  lockFaculty(id: string): Promise<FacultyRow | null>
  lockCareer(id: string): Promise<CareerRow | null>
  lockPeriod(id: string): Promise<PeriodRow | null>
  lockPeriodCalendar(): Promise<void>
  crossingPeriod(startsOn: string, endsOn: string, except: string | null): Promise<PeriodRow | null>
  lockActiveFaculty(id: string): Promise<boolean>
  careersOfFaculty(facultyId: string): Promise<string[]>
  /** Si el periodo tiene su proceso abierto o en pausa. */
  periodInProcess(periodId: string): Promise<boolean>
  periodFinalized(periodId: string): Promise<boolean>
  updateColumns(entity: "facultad" | "carrera" | "periodo", id: string, columns: Record<string, unknown>): Promise<void>
  facultyHasActiveCareers(id: string): Promise<boolean>
  careerInProgress(id: string): Promise<boolean>
  retireCareerUsers(id: string): Promise<number>
  setActive(entity: "facultad" | "carrera", id: string, active: boolean): Promise<void>
  guard<T>(confirmed: boolean, careerIds: string[], change: () => Promise<T>): Promise<T>
  sync(confirmed: boolean, careerIds: string[]): Promise<void>
}

export type GovernanceWriteDeps = {
  bridge: BridgeDeps
  now: () => number
  activeFacultyExists(id: string): Promise<boolean>
  facultyExists(id: string): Promise<boolean>
  careerCodeTaken(code: string, except: string | null): Promise<boolean>
  facultyNameTaken(name: string, except: string | null): Promise<boolean>
  transaction<T>(work: (tx: GovernanceWriteTx) => Promise<T>): Promise<T>
  files?: GovernanceFiles
  maxPostSize?: number
  deletions: AcademicDeletionDeps
}

function filesOf(deps: GovernanceWriteDeps): GovernanceFiles {
  return deps.files ?? { storage: storageWriter(), newObjectId: uuid7 }
}

const FACULTY_LOGO_DISK = "private"

type StoredFile = [disk: string, path: string]
type FileChanges = { written: StoredFile[]; removed: StoredFile[] }

const logoFolder = (facultyName: string): string => `logos/facultades/${pathName(facultyName, "facultad")}`

async function discardFiles(storage: StorageWriter, stored: StoredFile[]): Promise<void> {
  for (const [disk, path] of stored) {
    try {
      await storage.delete(disk, path)
    } catch (error) {
      console.warn("No se pudo borrar un logo que ya no se usa.", { path, error: error instanceof Error ? error.message : String(error) })
    }
  }
}

async function movedFacultyLogo(tx: GovernanceWriteTx, deps: GovernanceWriteDeps, facultyId: string, logo: StoredLogo, facultyName: string, changes: FileChanges): Promise<string | null> {
  const path = `${logoFolder(facultyName)}/${logo.path.split("/").pop()}`
  if (path === logo.path) return null
  const files = filesOf(deps)
  const content = await files.storage.get(logo.disk, logo.path)
  await files.storage.put(logo.disk, path, content)
  changes.written.push([logo.disk, path])
  const objectId = files.newObjectId()
  await tx.insertObject(logoObject(objectId, facultyId, logo.disk, path, content, deps.now()))
  return objectId
}

function logoObject(id: string, facultyId: string, disk: string, path: string, content: Buffer, storedAt: number): StoredObjectInput {
  return {
    id,
    disk,
    path,
    name: `logo-facultad-${facultyId}.png`,
    mime: "image/png",
    size: content.length,
    sha256: createHash("sha256").update(content).digest("hex"),
    classification: "logo_facultad",
    ownerId: null,
    storedAt,
  }
}

async function storeFacultyLogo(tx: GovernanceWriteTx, deps: GovernanceWriteDeps, facultyId: string, facultyName: string, file: UploadedFile, changes?: FileChanges): Promise<string> {
  let content: Buffer
  try {
    content = fitPng(file.bytes, FACULTY_LOGO)
  } catch (error) {
    if (error instanceof PngError) throw new Rejected(validationError({ logo: ["No se pudo leer el PNG."] }))
    throw error
  }
  const files = filesOf(deps)
  const path = `${logoFolder(facultyName)}/logo-${stampOf(deps.now())}.png`
  await files.storage.put(FACULTY_LOGO_DISK, path, content)
  changes?.written.push([FACULTY_LOGO_DISK, path])
  const objectId = files.newObjectId()
  await tx.insertObject(logoObject(objectId, facultyId, FACULTY_LOGO_DISK, path, content, deps.now()))
  return objectId
}

type GovernanceBody = { input: PhpArray; files: Record<string, UploadedFile | null> }

function readGovernanceBody(request: Request): Promise<GovernanceBody> {
  return requestBody(request)
}

function logoOf(body: GovernanceBody): PhpValue | UploadedFile | undefined {
  return body.files.logo !== undefined ? body.files.logo : body.input.logo
}

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/
const END_BEFORE_START = "La fecha de fin debe ser igual o posterior a la fecha de inicio."
const FINALIZED_PERIOD = "Este periodo ya tiene un proceso de sílabos finalizado: sus fechas quedan como historial y no se pueden cambiar."

export function periodLabel(startsOn: string, endsOn: string): string {
  const [startYear, startMonth] = startsOn.split("-").map(Number)
  const [endYear, endMonth] = endsOn.split("-").map(Number)
  const year = startYear === endYear ? String(startYear) : `${startYear}-${endYear}`
  // Written as the university syllabus writes it: «AGOSTO-DICIEMBRE 2026».
  return `${MONTHS[startMonth - 1]}-${MONTHS[endMonth - 1]} ${year}`.toUpperCase()
}

function shortDay(value: string): string {
  const [year, month, day] = value.split("-").map(Number)
  return `${day} ${MONTHS[month - 1].slice(0, 3).toLowerCase()} ${year}`
}

async function assertPeriodIsFree(tx: GovernanceWriteTx, startsOn: string, endsOn: string, except: string | null): Promise<void> {
  await tx.lockPeriodCalendar()
  const other = await tx.crossingPeriod(startsOn, endsOn, except)
  if (other === null) return
  throw new Rejected(validationError({ starts_on: [`Las fechas se cruzan con el periodo ${other.code} (${shortDay(other.startsOn)} – ${shortDay(other.endsOn)}).`] }))
}

export function phpIntCast(value: PhpValue | undefined): number {
  if (typeof value === "number") return Math.trunc(value)
  if (typeof value === "boolean") return value ? 1 : 0
  if (typeof value === "string") {
    const match = /^\s*[+-]?\d+/.exec(value)
    return match ? Number(match[0]) : 0
  }
  return 0
}

function periodAfter(errors: Record<string, string[]>, input: PhpArray, creating: boolean): void {
  const startsOn = typeof input.starts_on === "string" && DATE_ONLY.test(input.starts_on) ? input.starts_on : null
  const endsOn = typeof input.ends_on === "string" && DATE_ONLY.test(input.ends_on) ? input.ends_on : null
  if (creating && startsOn !== null && endsOn !== null && endsOn < startsOn) mergeErrors(errors, "ends_on", [END_BEFORE_START])
}


async function validatePeriod(input: PhpArray, creating: boolean): Promise<Record<string, string[]>> {
  for (const key of ["starts_on", "ends_on"]) if (typeof input[key] === "string" || typeof input[key] === "number") input[key] = plainDateOf(input[key]) as PhpValue
  const errors = (await validateSchema(periodSchema({ startsOn: input.starts_on, creating }), input)).errors ?? {}
  periodAfter(errors, input, creating)
  return errors
}

async function careerSession(request: Request, deps: GovernanceWriteDeps): Promise<AppSession | Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  if (!session.user.active || session.activeRole?.role !== "administrador") return forbidden()
  return session
}

async function unauthorizedEntity(request: Request, deps: GovernanceWriteDeps): Promise<Response> {
  const session = await careerSession(request, deps)
  return session instanceof Response ? session : forbidden()
}

async function run(original: Request, deps: GovernanceWriteDeps, work: () => Promise<Response>): Promise<Response> {
  return settle(original, deps, async () => {
    try {
      return await work()
    } catch (error) {
      if (error instanceof GenerationRejected) return validationError(error.errors)
      throw error
    }
  })
}

export async function createGovernanceRecord(request: Request, entity: string, deps: GovernanceWriteDeps): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize ?? postMaxSize())
  if (tooLarge !== null) return tooLarge
  const original = request.clone()
  if (!["facultad", "carrera", "periodo"].includes(entity)) return unauthorizedEntity(request, deps)
  const body = await readGovernanceBody(request.clone())
  const session = await careerSession(request, deps)
  if (session instanceof Response) return session
  const input = body.input
  let errors: Record<string, string[]>
  try {
    if (entity === "facultad") {
      errors = (await validateSchema(facultySchema({ nameAvailable: async (value) => !(await deps.facultyNameTaken(String(value), null)), updating: false }), input)).errors ?? {}
      const logo = logoErrors(logoOf(body), "logotipo", true)
      if (logo.length > 0) errors.logo = logo
    } else if (entity === "carrera") {
      errors =
        (
          await validateSchema(
            careerSchema({ facultyExists: (value) => deps.activeFacultyExists(String(value)), codeAvailable: async (value) => !(await deps.careerCodeTaken(String(value), null)), updating: false }),
            input,
          )
        ).errors ?? {}
    } else errors = await validatePeriod(input, true)
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    throw error
  }
  if (Object.keys(errors).length > 0) return validationError(errors)
  return run(original, deps, async () => {
    const id = await deps.transaction(async (tx) => {
      if (entity === "facultad") {
        const created = await tx.createFaculty({ name: input.nombre as string })
        const objectId = await storeFacultyLogo(tx, deps, created, input.nombre as string, logoOf(body) as UploadedFile)
        await tx.updateColumns("facultad", created, { logo_archivo_id: objectId })
        return created
      }
      if (entity === "carrera") {
        const created = await tx.createCareer({ facultyId: input.faculty_id as string, code: input.code as string, name: input.nombre as string })
        await tx.openCareerInProcess(created)
        return created
      }
      const startsOn = input.starts_on as string
      const endsOn = input.ends_on as string
      await assertPeriodIsFree(tx, startsOn, endsOn, null)
      return tx.createPeriod({ code: periodLabel(startsOn, endsOn), startsOn, endsOn })
    })
    return apiJson({ message: "Registro institucional creado.", id }, 201)
  })
}

type Dirty = { column: string; before: unknown; after: unknown }

export async function updateGovernanceRecord(request: Request, entity: string, recordId: string, deps: GovernanceWriteDeps): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize ?? postMaxSize())
  if (tooLarge !== null) return tooLarge
  const original = request.clone()
  if (!["facultad", "carrera", "periodo"].includes(entity)) return unauthorizedEntity(request, deps)
  const body = await readGovernanceBody(request.clone())
  const session = await careerSession(request, deps)
  if (session instanceof Response) return session
  const input = body.input
  let logo: UploadedFile | null = null
  let errors: Record<string, string[]>
  try {
    if (entity === "facultad") {
      errors = (await validateSchema(facultySchema({ nameAvailable: async (value) => !(await deps.facultyNameTaken(String(value), recordId)), updating: true }), input)).errors ?? {}
      const value = logoOf(body)
      const logoProblems = logoErrors(value, "logotipo", false)
      if (logoProblems.length > 0) {
        const { confirm_purge: purgeErrors, ...rest } = errors
        errors = { ...rest, logo: logoProblems, ...(purgeErrors ? { confirm_purge: purgeErrors } : {}) }
      } else if (isUploadedFile(value)) logo = value
    } else if (entity === "carrera") {
      errors =
        (
          await validateSchema(
            careerSchema({ facultyExists: (value) => deps.facultyExists(String(value)), codeAvailable: async (value) => !(await deps.careerCodeTaken(String(value), recordId)), updating: true }),
            input,
          )
        ).errors ?? {}
    } else errors = await validatePeriod(input, false)
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    throw error
  }
  if (Object.keys(errors).length > 0) return validationError(errors)
  const confirmed = requestBoolean(input.confirm_purge)
  const changes: FileChanges = { written: [], removed: [] }
  return run(original, deps, async () => {
    try {
      await saveGovernanceRecord()
    } catch (error) {
      await discardFiles(filesOf(deps).storage, changes.written)
      throw error
    }
    await discardFiles(filesOf(deps).storage, changes.removed)
    return apiJson({ message: "Datos institucionales actualizados." })
  })

  async function saveGovernanceRecord(): Promise<void> {
    await deps.transaction(async (tx) => {
      if (entity === "periodo") {
        const period = await tx.lockPeriod(recordId)
        if (period === null) throw new Missing(MODELS.period, recordId)
        if (await tx.periodInProcess(period.id)) throw new Rejected(validationError({ process: [CONVOCATION_LOCK_REASON] }))
        if (await tx.periodFinalized(period.id)) throw new Rejected(validationError({ record: [FINALIZED_PERIOD] }))
        const startsOn = input.starts_on as string
        const endsOn = input.ends_on as string
        if (startsOn !== period.startsOn || endsOn !== period.endsOn) await assertPeriodIsFree(tx, startsOn, endsOn, period.id)
        const columns: [string, unknown, unknown][] = [
          ["codigo_periodo_academico", period.code, periodLabel(startsOn, endsOn)],
          ["fecha_inicio_periodo", period.startsOn, startsOn],
          ["fecha_fin_periodo", period.endsOn, endsOn],
        ]
        const dirty = columns.filter(([, before, after]) => before !== after)
        if (dirty.length > 0) await tx.updateColumns("periodo", period.id, Object.fromEntries(dirty.map(([column, , after]) => [column, after])))
        return
      }
      if (entity === "facultad") {
        const faculty = await tx.lockFaculty(recordId)
        if (faculty === null) throw new Missing(MODELS.faculty, recordId)
        const careers = await tx.careersOfFaculty(faculty.id)
        await tx.guard(
          confirmed,
          careers,
          async () => {
            const dirty: Dirty[] = []
            if (faculty.name !== input.nombre) dirty.push({ column: "nombre_facultad", before: faculty.name, after: input.nombre })
            if (dirty.length === 0 && logo === null) return
            const columns: Record<string, unknown> = Object.fromEntries(dirty.map((item) => [item.column, item.after]))
            if (logo !== null) columns.logo_archivo_id = await storeFacultyLogo(tx, deps, faculty.id, input.nombre as string, logo, changes)
            else if (faculty.logo !== null && faculty.name !== input.nombre) {
              const moved = await movedFacultyLogo(tx, deps, faculty.id, faculty.logo, input.nombre as string, changes)
              if (moved !== null) columns.logo_archivo_id = moved
            }
            await tx.updateColumns("facultad", faculty.id, columns)
            if (faculty.logo !== null && columns.logo_archivo_id !== undefined) {
              await tx.deleteObject(faculty.logo.id)
              changes.removed.push([faculty.logo.disk, faculty.logo.path])
            }
            await tx.sync(confirmed, await tx.careersOfFaculty(faculty.id))
          },
        )
        return
      }
      const career = await tx.lockCareer(recordId)
      if (career === null) throw new Missing(MODELS.career, recordId)
      await tx.guard(
        confirmed,
        [career.id],
        async () => {
          const facultyId = input.faculty_id as string
          if (career.facultyId !== facultyId && !(await tx.lockActiveFaculty(facultyId))) {
            throw new Rejected(validationError({ faculty_id: ["Seleccione una facultad activa para reasignar la carrera."] }))
          }
          const dirty: Dirty[] = []
          if (career.facultyId !== facultyId) dirty.push({ column: "facultad_id", before: career.facultyId, after: facultyId })
          if (career.code !== input.code) dirty.push({ column: "codigo_carrera", before: career.code, after: input.code })
          if (career.name !== input.nombre) dirty.push({ column: "nombre_carrera", before: career.name, after: input.nombre })
          if (dirty.length === 0) return
          await tx.updateColumns("carrera", career.id, Object.fromEntries(dirty.map((item) => [item.column, item.after])))
          await tx.sync(confirmed, [career.id])
        },
      )
    })
  }
}

export async function setGovernanceStatus(request: Request, entity: string, recordId: string, deps: GovernanceWriteDeps): Promise<Response> {
  const original = request.clone()
  if (!["facultad", "carrera"].includes(entity)) return unauthorizedEntity(request, deps)
  const session = await careerSession(request.clone(), deps)
  if (session instanceof Response) return session
  const input = await requestInput(request)
  const { errors } = await validateSchema(statusSchema, input)
  if (errors !== null) return validationError(errors)
  const active = requestBoolean(input.active)
  return run(original, deps, async () => {
    await deps.transaction(async (tx) => {
      const record = entity === "facultad" ? await tx.lockFaculty(recordId) : await tx.lockCareer(recordId)
      if (record === null) throw new Missing(entity === "facultad" ? MODELS.faculty : MODELS.career, recordId)
      if (!active) {
        const blocked =
          entity === "facultad"
            ? (await tx.facultyHasActiveCareers(record.id))
              ? "Desactive primero las carreras activas de esta facultad."
              : null
            : (await tx.careerInProgress(record.id))
              ? "La carrera participa en un proceso de sílabos en curso. Espere a que se cierre."
              : null
        if (blocked !== null) throw new Rejected(validationError({ record: [blocked] }))
        if (entity === "carrera") await tx.retireCareerUsers(record.id)
      }
      await tx.setActive(entity as "facultad" | "carrera", record.id, active)
      if (entity === "carrera" && active) await tx.openCareerInProcess(record.id)
    })
    return apiJson({ message: active ? "Registro reactivado." : "Registro desactivado sin borrar su historial." })
  })
}

export async function postGovernanceRecord(request: Request, entity: string, recordId: string, deps: GovernanceWriteDeps): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize ?? postMaxSize())
  if (tooLarge !== null) return tooLarge
  const method = await spoofedMethod(request)
  if (method === "PATCH") return updateGovernanceRecord(request, entity, recordId, deps)
  if (method === "DELETE") return deleteGovernanceRecord(request, entity, recordId, deps.deletions)
  return unmatchedRoute(new Request(request.url, { method: method === "POST" ? "POST" : method, headers: request.headers }))
}
