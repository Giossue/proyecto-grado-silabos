import type { RequiredDocuments } from "../academic/requiredDocuments"
import { failModelNotFound } from "../http/failures"
import { MODELS } from "../http/models"
import { templateFields, type SyllabusTemplate } from "../configuration/templatePresentation"
import type { TemplateStore } from "../shared/templateStore"
import { facultyLogoProblem, institutionalDocumentsProblem, TEMPLATE_WITHOUT_DOCUMENT, templateProblem } from "../syllabus/processes"
import type { ConvocationRecord, ProcessRecord } from "./dashboard"

export type SetupStep = { key: string; label: string; hint: string; done: boolean; action: string | null }
export type SetupChecklist = { title: string; intro: string; done: number; total: number; started: boolean; ready: boolean; steps: SetupStep[] }

export type CareerReadinessFacts = {
  subjectsCount: number
  scheduledSubjectIds: string[]
  scheduledWithParallels: number
  parallelTotal: number
  parallelsWithTeacher: number
}

export type CoordinatorReadiness = {
  process: ProcessRecord | null
  convocation: ConvocationRecord | null
  curriculumReady: boolean
  scheduledTotal: number
  scheduledWithParallels: number
  parallelTotal: number
  parallelsWithTeacher: number
}

export type ProcessSyllabusCounts = { total: number; approved: number; notStarted: number; inReview: number }

export interface SetupRepository {
  activeFacultyExists(): Promise<boolean>
  facultiesWithoutLogo(): Promise<string[]>
  activeCareerCount(): Promise<number>
  activeCareersWithoutCoordinator(): Promise<number>
  activeUserWithRole(role: string): Promise<boolean>
  processExists(): Promise<boolean>
  templateHasDocument(): Promise<boolean>
  processSyllabusCounts(processId: string): Promise<ProcessSyllabusCounts>
  careerReadiness(careerId: string): Promise<CareerReadinessFacts | null>
  careerHasActiveTeacher(careerId: string): Promise<boolean>
  requiredDocuments(careerId: string | null): Promise<RequiredDocuments>
}


const TEMPLATE_HINT = "En «Formulario», las preguntas del docente; en «Documento», la hoja de Word que usa sus respuestas."

function step(key: string, label: string, hint: string, done: boolean, action: string | null = null): SetupStep {
  return { key, label, hint, done, action }
}

function build(title: string, intro: string, steps: SetupStep[], start: SetupStep | null = null, startAction: string | null = null, warnings: string[] = []): SetupChecklist {
  const all = [...steps]
  const ready = steps.every((item) => item.done || warnings.includes(item.key))
  if (start !== null) all.push(startAction === null ? start : { ...start, action: !start.done && ready ? startAction : null })
  return { title, intro, done: all.filter((item) => item.done).length, total: all.length, started: start?.done === true, ready, steps: all }
}

function documentsStep(label: string, { required, missing }: RequiredDocuments, problem: string | null = null): SetupStep[] {
  const uploaded = `${required - missing.length} de ${required} obligatorios subidos.`
  return required === 0 ? [] : [step("documents", label, problem ?? uploaded, missing.length === 0)]
}

async function templateStepProblem(template: SyllabusTemplate | null, setup: SetupRepository): Promise<string | null> {
  if (template === null) return "La plantilla institucional no existe."
  return templateProblem(template, template.definition) ?? ((await setup.templateHasDocument()) ? null : TEMPLATE_WITHOUT_DOCUMENT)
}

export async function administratorSetup(setup: SetupRepository, templates: TemplateStore): Promise<SetupChecklist> {
  const careersWithoutCoordinator = await setup.activeCareersWithoutCoordinator()
  const careerCount = await setup.activeCareerCount()
  const facultyExists = await setup.activeFacultyExists()
  const logoProblem = facultyLogoProblem((await setup.facultiesWithoutLogo()).length)
  const documents = await setup.requiredDocuments(null)
  const accountsReady = (await setup.activeUserWithRole("coordinador")) && (await setup.activeUserWithRole("bibliotecario"))
  const template = await templates.template()
  const problem = await templateStepProblem(template, setup)
  const hint = problem !== null && template !== null && templateFields(template).length > 0 ? problem : TEMPLATE_HINT
  return build(
    "Antes de empezar",
    "Para abrir se exigen el logo de cada facultad, la plantilla y los documentos institucionales obligatorios; el proceso se abre en todas las carreras activas.",
    [
      step("faculties", "Registrar las facultades", logoProblem ?? "Cargue el logo de cada facultad; va en el encabezado del sílabo.", facultyExists && logoProblem === null),
      step(
        "careers",
        "Registrar las carreras",
        "Cada carrera pertenece a una facultad. Puede importarlas desde Excel.",
        careerCount > 0,
      ),
      step(
        "accounts",
        "Crear las cuentas de coordinación y de biblioteca",
        "Al menos una de cada una, también por importación desde Excel. Los docentes los crea cada Coordinación.",
        accountsReady,
      ),
      step(
        "coordinators",
        "Asignar un coordinador a cada carrera",
        careerCount === 0
          ? "Primero registre las carreras."
          : careersWithoutCoordinator > 0
            ? `Sin coordinador: ${careersWithoutCoordinator} de ${careerCount} carreras. No impide abrir.`
            : "Todas las carreras tienen coordinador.",
        careerCount > 0 && careersWithoutCoordinator === 0,
      ),
      step("template", "Configurar la plantilla del sílabo", hint, problem === null),
      ...documentsStep("Subir los documentos institucionales", documents, institutionalDocumentsProblem(documents.missing.length)),
    ],
    step(
      "process",
      "Abrir el proceso de sílabos",
      "Desde Periodos académicos, indique las fechas del periodo académico y, dentro de ellas, las de elaboración y entrega. Se abre en todas las carreras activas.",
      await setup.processExists(),
    ),
    "open_process",
    [...(logoProblem === null ? ["faculties"] : []), "careers", "accounts", "coordinators"],
  )
}

export async function coordinatorReadiness(
  careerId: string,
  process: ProcessRecord | null,
  convocation: (careerId: string, processId: string) => Promise<ConvocationRecord | null>,
  setup: SetupRepository,
): Promise<CoordinatorReadiness> {
  const facts = await setup.careerReadiness(careerId)
  if (facts === null) failModelNotFound(MODELS.career, careerId)
  return {
    process,
    convocation: process === null ? null : await convocation(careerId, process.id),
    curriculumReady: facts.subjectsCount > 0,
    scheduledTotal: facts.scheduledSubjectIds.length,
    scheduledWithParallels: facts.scheduledWithParallels,
    parallelTotal: facts.parallelTotal,
    parallelsWithTeacher: facts.parallelsWithTeacher,
  }
}

export async function coordinatorSetup(careerId: string | null, readiness: CoordinatorReadiness | null, setup: SetupRepository): Promise<SetupChecklist> {
  if (careerId === null || readiness === null) return build("Antes de empezar", "", [])
  const period = readiness.process?.period ?? null
  const started = readiness.convocation !== null
  const { scheduledTotal, scheduledWithParallels, parallelTotal, parallelsWithTeacher } = readiness
  const warning = parallelsWithTeacher > 0 ? " No impide empezar." : " Se necesita al menos uno."
  const documents = await setup.requiredDocuments(careerId)
  const checklist = build(
    started ? "Pendientes" : "Antes de empezar",
    "Cuando Administración abre el proceso de sílabos se crea un sílabo por paralelo con su docente; los demás se crean al asignarlo.",
    [
      step(
        "curriculum",
        "Registrar la malla y sus materias",
        "Ciclos, materias, horas, créditos y prerrequisitos. Se edita desde la vista de la malla.",
        readiness.curriculumReady,
      ),
      step(
        "scheduled_subjects",
        "Programar las materias del período",
        period === null ? "Disponible cuando Administración abra el proceso de sílabos." : `Registre las materias que se impartirán en ${period}.`,
        scheduledTotal > 0,
      ),
      step(
        "teachers",
        "Registrar a los docentes",
        "Cree sus cuentas. Puede asignarles paralelos aunque todavía no hayan activado la suya.",
        await setup.careerHasActiveTeacher(careerId),
      ),
      step(
        "parallels",
        "Crear los paralelos con su docente",
        scheduledTotal === 0
          ? "Primero programe las materias del período."
          : scheduledWithParallels < scheduledTotal
            ? `${scheduledWithParallels} de ${scheduledTotal} materias programadas tienen paralelos.${warning}`
            : `${parallelsWithTeacher} de ${parallelTotal} paralelos tienen un docente vigente.${warning}`,
        scheduledTotal > 0 && scheduledWithParallels === scheduledTotal && parallelTotal > 0 && parallelsWithTeacher === parallelTotal,
      ),
      ...documentsStep("Subir los documentos de la carrera", documents, documents.missing.length === 0 ? null : `${documents.required - documents.missing.length} de ${documents.required} obligatorios subidos. No impide empezar.`),
    ],
  )
  return { ...checklist, started }
}

export async function administratorMetrics(process: ProcessRecord | null, setup: SetupRepository) {
  if (process === null) return []
  const { total, approved, notStarted, inReview } = await setup.processSyllabusCounts(process.id)
  const finished = process.state === "cerrado"
  const withTeacher = total - approved - inReview
  return [
    {
      key: "progress",
      label: "Avance del proceso",
      value: total === 0 ? 0 : Math.round((approved * 100) / total),
      suffix: "%",
      hint: `${approved} de ${total} sílabos aprobados`,
    },
    {
      key: "with_teacher",
      label: "Pendientes del docente",
      value: withTeacher,
      suffix: null,
      hint: withTeacher === 0 ? "Sin pendientes" : notStarted > 0 ? `${notStarted} sin iniciar` : finished ? "Quedaron en borrador, corrección o firma" : "En borrador, corrección o firma",
    },
    {
      key: "in_review",
      label: "Pendientes de revisión",
      value: inReview,
      suffix: null,
      hint: inReview === 0 ? "Sin pendientes" : finished ? "Quedaron en Coordinación o Biblioteca" : "En Coordinación o Biblioteca",
    },
  ]
}
