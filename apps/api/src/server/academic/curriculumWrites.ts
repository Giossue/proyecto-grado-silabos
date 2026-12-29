import { MODELS } from "../http/models"
import type { BridgeDeps } from "../auth/types"
import { requestInput, type PhpArray } from "../http/input"
import { apiJson, validationError } from "../http/responses"
import type { z } from "zod"
import { curriculumConfigurationSchema, requirementSchema, subjectLayoutSchema } from "@silabos/shared/schemas/academic"
import { validateSchema } from "../http/schemaValidation"
import { requestBoolean } from "../syllabus/inProgressWorkHelpers"
import { Missing, settle } from "../syllabus/reviewDecisions"
import { careerSession, invalid, type CareerContext } from "./careerWrites"
import { phpIntCast } from "./governanceWrites"
import { CAREER_PAUSE_LOCK_REASON } from "./structure"
import { unmatchedRoute, routeAllows } from "../http/router"

/** The malla addressed by `curriculum/:curriculum`, locked for the change. */
type CurriculumMalla = { id: string; cycleCount: number }
type CurriculumSubject = { id: string; code: string; name: string; cycle: number | null; position: number }

export interface CurriculumTx {
  careerLocked(careerId: string): Promise<boolean>
  lockMalla(careerId: string, mallaId: string): Promise<CurriculumMalla | null>
  maxCycle(mallaId: string): Promise<number | null>
  updateCycleCount(mallaId: string, cycleCount: number): Promise<void>
  lockSubjects(mallaId: string, subjectIds: string[]): Promise<{ id: string; cycle: number | null }[]>
  prerequisites(mallaId: string): Promise<{ subjectId: string; requirementId: string }[]>
  findRequirement(subjectId: string, requirementId: string): Promise<{ id: string } | null>
  insertRequirement(subjectId: string, requirementId: string): Promise<string>
  lockRequirement(requirementId: string, mallaId: string): Promise<{ id: string } | null>
  deleteRequirement(requirementId: string): Promise<void>
  lockSubject(subjectId: string, mallaId: string): Promise<CurriculumSubject | null>
  subjectUsage(subjectId: string): Promise<{ parallels: number; syllabi: number }>
  deleteSubject(subjectId: string): Promise<void>
  lockCycleSubjects(mallaId: string, cycle: number): Promise<{ id: string; position: number }[]>
  setPosition(subjectId: string, position: number): Promise<void>
  sync(confirmed: boolean, careerId: string): Promise<void>
  guard<T>(confirmed: boolean, careerId: string, change: () => Promise<T>): Promise<T>
}

export type CurriculumDeps = {
  bridge: BridgeDeps
  careerActive(careerId: string): Promise<boolean>
  transaction<T>(work: (tx: CurriculumTx) => Promise<T>): Promise<T>
}

type Mutation = (tx: CurriculumTx, malla: CurriculumMalla, context: CareerContext, input: PhpArray) => Promise<string>

async function curriculumChange(
  request: Request,
  ids: string[],
  deps: CurriculumDeps,
  schema: ((input: PhpArray) => z.ZodType) | null,
  mutate: Mutation,
  requestedCareerId: string | null,
): Promise<Response> {
  const original = request.clone()
  if (!routeAllows(request)) return unmatchedRoute(request)
  const context = await careerSession(request.clone(), deps.bridge, deps.careerActive, requestedCareerId)
  if (context instanceof Response) return context
  const input = await requestInput(request)
  const errors = schema === null ? null : (await validateSchema(schema(input), input)).errors
  if (errors !== null) return validationError(errors)
  return settle(original, deps, async () => {
    const message = await deps.transaction((tx) => curriculumMutation(tx, context, ids[0], input, mutate))
    return apiJson({ message })
  })
}

function confirmedSync(tx: CurriculumTx, context: CareerContext, input: PhpArray): Promise<void> {
  return tx.sync(requestBoolean(input.confirm_purge), context.careerId)
}

export function updateCurriculumConfiguration(request: Request, curriculumId: string, deps: CurriculumDeps, requestedCareerId: string | null = null): Promise<Response> {
  return curriculumChange(
    request,
    [curriculumId],
    deps,
    () => curriculumConfigurationSchema,
    async (tx, malla, context, input) => {
      const cycleCount = phpIntCast(input.cycle_count)
      const lastUsed = (await tx.maxCycle(malla.id)) ?? 0
      if (lastUsed > cycleCount) throw invalid("cycle_count", `Existen materias en el ciclo ${lastUsed}. Muévalas antes de reducir la malla.`)
      await tx.updateCycleCount(malla.id, cycleCount)
      await confirmedSync(tx, context, input)
      return "Configuración de la malla actualizada."
    },
    requestedCareerId,
  )
}

function createsCycle(relations: { subjectId: string; requirementId: string }[], subjectId: string, requirementId: string): boolean {
  const pending = [requirementId]
  const visited = new Set<string>()
  while (pending.length > 0) {
    const current = pending.pop() as string
    if (current === subjectId) return true
    if (visited.has(current)) continue
    visited.add(current)
    for (const relation of relations) if (relation.subjectId === current) pending.push(relation.requirementId)
  }
  return false
}

export async function addRequirement(tx: CurriculumTx, malla: CurriculumMalla, context: CareerContext, input: PhpArray): Promise<string> {
  const subjectId = input.subject_id as string
  const requirementId = input.requirement_id as string
  const subjects = await tx.lockSubjects(malla.id, [subjectId, requirementId])
  if (subjects.length !== 2) throw invalid("requirement_id", "Ambas materias deben pertenecer a la malla actual.")
  const subjectCycle = subjects.find((subject) => subject.id === subjectId)?.cycle ?? 0
  const requirementCycle = subjects.find((subject) => subject.id === requirementId)?.cycle ?? 0
  if (requirementCycle >= subjectCycle) throw invalid("requirement_id", "Un prerrequisito debe estar en un ciclo anterior.")
  if (createsCycle(await tx.prerequisites(malla.id), subjectId, requirementId)) {
    throw invalid("requirement_id", "La relación produciría un ciclo de prerrequisitos.")
  }
  const message = "Prerrequisito agregado."
  if ((await tx.findRequirement(subjectId, requirementId)) !== null) return message
  await tx.insertRequirement(subjectId, requirementId)
  await confirmedSync(tx, context, input)
  return message
}

export async function curriculumMutation(tx: CurriculumTx, context: CareerContext, curriculumId: string, input: PhpArray, mutate: Mutation): Promise<string> {
  return tx.guard(requestBoolean(input.confirm_purge), context.careerId, async () => {
    if (context.session.activeRole?.role !== "coordinador" && await tx.careerLocked(context.careerId)) throw invalid("process", CAREER_PAUSE_LOCK_REASON)
    const malla = await tx.lockMalla(context.careerId, curriculumId)
    if (malla === null) throw new Missing(MODELS.career, curriculumId)
    return mutate(tx, malla, context, input)
  })
}

export function createSubjectRequirement(request: Request, curriculumId: string, deps: CurriculumDeps, requestedCareerId: string | null = null): Promise<Response> {
  return curriculumChange(
    request,
    [curriculumId],
    deps,
    (input) => requirementSchema({ subjectId: input.subject_id, hasSubject: "subject_id" in input }),
    addRequirement,
    requestedCareerId,
  )
}

export function deleteSubjectRequirement(request: Request, curriculumId: string, requirementId: string, deps: CurriculumDeps, requestedCareerId: string | null = null): Promise<Response> {
  return curriculumChange(request, [curriculumId, requirementId], deps, null, async (tx, malla, context, input) => {
    const requirement = await tx.lockRequirement(requirementId, malla.id)
    if (requirement === null) throw new Missing(MODELS.requirement, requirementId)
    await tx.deleteRequirement(requirement.id)
    await confirmedSync(tx, context, input)
    return "Relación académica eliminada."
  }, requestedCareerId)
}

export function deleteCurriculumSubject(request: Request, curriculumId: string, subjectId: string, deps: CurriculumDeps, requestedCareerId: string | null = null): Promise<Response> {
  return curriculumChange(request, [curriculumId, subjectId], deps, null, async (tx, malla, context, input) => {
    const subject = await tx.lockSubject(subjectId, malla.id)
    if (subject === null) throw new Missing(MODELS.subject, subjectId)
    const { parallels, syllabi } = await tx.subjectUsage(subject.id)
    if (parallels > 0 || syllabi > 0) {
      const blockers: string[] = []
      if (parallels > 0) blockers.push(parallels === 1 ? "1 paralelo" : `${parallels} paralelos`)
      if (syllabi > 0) blockers.push(syllabi === 1 ? "1 sílabo" : `${syllabi} sílabos`)
      const option = syllabi > 0 ? "Para que no genere más sílabos, edítela y desactive «Puede generar sílabos»." : "Elimine antes sus paralelos en «Materias y asignaciones»."
      throw invalid("subject", `No se puede eliminar «${subject.name}»: tiene ${blockers.join(" y ")}. ${option}`)
    }
    await tx.deleteSubject(subject.id)
    await confirmedSync(tx, context, input)
    return "Materia eliminada de la malla."
  }, requestedCareerId)
}

export function updateSubjectLayout(request: Request, curriculumId: string, deps: CurriculumDeps, requestedCareerId: string | null = null): Promise<Response> {
  return curriculumChange(
    request,
    [curriculumId],
    deps,
    () => subjectLayoutSchema,
    async (tx, malla, context, input) => {
      const cycle = phpIntCast(input.cycle)
      if (cycle > malla.cycleCount) throw invalid("cycle", "El ciclo excede la configuración de la malla.")
      const subject = await tx.lockSubject(input.subject_id as string, malla.id)
      if (subject === null) throw new Missing(MODELS.subject)
      if (cycle !== subject.cycle) throw invalid("cycle", "Una materia solo puede reordenarse dentro de su ciclo.")
      const ordered = (await tx.lockCycleSubjects(malla.id, cycle)).filter((item) => item.id !== subject.id)
      const position = Math.min(phpIntCast(input.position), ordered.length)
      const moving = { id: subject.id, position: subject.position }
      ordered.splice(position, 0, moving)
      for (const [index, item] of ordered.entries()) {
        if (item.position === index) continue
        await tx.setPosition(item.id, index)
        item.position = index
      }
      await confirmedSync(tx, context, input)
      return "Posición de la materia actualizada."
    },
    requestedCareerId,
  )
}
