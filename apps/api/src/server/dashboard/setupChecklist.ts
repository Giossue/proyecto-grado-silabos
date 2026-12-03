import { failModelNotFound } from "../http/failures"
import { MODELS } from "../http/models"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import type { TemplateStore } from "../shared/templateStore"
import { templateProblem } from "../syllabus/processes"
import type { ConvocationRecord, ProcessRecord } from "./dashboard"

export type SetupStep = { key: string; label: string; hint: string; done: boolean; action: string | null }
export type SetupChecklist = { title: string; intro: string; done: number; total: number; started: boolean; steps: SetupStep[] }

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

export interface SetupRepository {
  activeFacultyExists(): Promise<boolean>
  activeFacultiesWithoutLogo(): Promise<number>
  activeCareerCount(): Promise<number>
  activeCareersWithoutCoordinator(): Promise<number>
  activeUserWithRole(role: string): Promise<boolean>
  processExists(): Promise<boolean>
  templateHasFields(templateId: string): Promise<boolean>
  processSyllabusCounts(processId: string): Promise<{ total: number; approved: number; notStarted: number }>
  careerReadiness(careerId: string): Promise<CareerReadinessFacts | null>
  careerHasActiveTeacher(careerId: string): Promise<boolean>
}


const TEMPLATE_HINT = "Secciones y campos; en cada campo, «¿Quién lo llena?»: Docente o Nadie (texto fijo). El mismo editor permite texto, listas y tablas."
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

function step(key: string, label: string, hint: string, done: boolean, action: string | null = null): SetupStep {
  return { key, label, hint, done, action }
}

function build(title: string, intro: string, steps: SetupStep[], start: SetupStep | null = null, startAction: string | null = null, warnings: string[] = []): SetupChecklist {
  const all = [...steps]
  if (start !== null) {
    const previousDone = steps.every((item) => item.done || warnings.includes(item.key))
    all.push(startAction === null ? start : { ...start, action: !start.done && previousDone ? startAction : null })
  }
  return { title, intro, done: all.filter((item) => item.done).length, total: all.length, started: start?.done === true, steps: all }
}

export async function templateHasStructure(template: SyllabusTemplate, setup: SetupRepository): Promise<boolean> {
  return template.sections.length > 0 && template.sections.some((section) => section.blocks.length > 0) && (await setup.templateHasFields(template.id))
}

async function templateStepProblem(template: SyllabusTemplate | null): Promise<string | null> {
  if (template === null) return "La plantilla institucional no existe."
  return templateProblem(template, template.definition)
}

function facultiesHint(exists: boolean, withoutLogo: number): string {
  if (!exists || withoutLogo === 0) return "Cargue el logo de cada facultad; va en el encabezado del sílabo."
  return withoutLogo === 1 ? "Falta el logo de 1 facultad. No impide abrir." : `Falta el logo de ${withoutLogo} facultades. No impide abrir.`
}

export async function administratorSetup(setup: SetupRepository, templates: TemplateStore): Promise<SetupChecklist> {
  const careersWithoutCoordinator = await setup.activeCareersWithoutCoordinator()
  const careerCount = await setup.activeCareerCount()
  const facultyExists = await setup.activeFacultyExists()
  const facultiesWithoutLogo = facultyExists ? await setup.activeFacultiesWithoutLogo() : 0
  const accountsReady = (await setup.activeUserWithRole("coordinador")) && (await setup.activeUserWithRole("bibliotecario"))
  const template = await templates.template()
  const problem = await templateStepProblem(template)
  const hint = problem !== null && template !== null && (await templateHasStructure(template, setup)) ? problem : TEMPLATE_HINT
  return build(
    "Antes de empezar",
    "Para abrir solo se exige la plantilla; el proceso se abre en todas las carreras activas.",
    [
      step("faculties", "Registrar las facultades", facultiesHint(facultyExists, facultiesWithoutLogo), facultyExists && facultiesWithoutLogo === 0),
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
            ? `Faltan ${careersWithoutCoordinator} de ${careerCount} carreras. No impide abrir.`
            : "Todas las carreras tienen coordinador.",
        careerCount > 0 && careersWithoutCoordinator === 0,
      ),
      step("template", "Armar la plantilla del sílabo", hint, problem === null),
    ],
    step(
      "process",
      "Abrir el proceso de sílabos",
      "Desde Periodos académicos, indique las fechas del periodo lectivo y de elaboración y entrega. Se abre en todas las carreras activas.",
      await setup.processExists(),
    ),
    "open_process",
    ["faculties", "careers", "accounts", "coordinators"],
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
  const checklist = build(
    started ? "Pendientes" : "Antes de empezar",
    "Cuando Administración abre el proceso de sílabos se crea un sílabo por paralelo con su docente; los demás se crean al asignarlo.",
    [
      step(
        "curriculum",
        "Armar la malla con sus materias",
        "Ciclos, materias, horas, créditos y prerrequisitos. Se edita desde la vista de la malla.",
        readiness.curriculumReady,
      ),
      step(
        "scheduled_subjects",
        "Programar las materias del período",
        period === null ? "Espera a que Administración abra el proceso de sílabos para saber cuál es." : `Registre las materias que se impartirán en ${period}.`,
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
    ],
  )
  return { ...checklist, started }
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function dayOfMonth(day: string): string {
  const [, month, date] = day.split("-")
  return `${Number(date)} de ${MONTHS[Number(month) - 1]}`
}

export async function administratorMetrics(process: ProcessRecord | null, setup: SetupRepository, today: string) {
  const none = process === null ? "Sin proceso en curso" : null
  const counts = process === null ? { total: 0, approved: 0, notStarted: 0 } : await setup.processSyllabusCounts(process.id)
  const dueOn = process?.dueOn ?? null
  const days = dueOn === null ? 0 : Math.max(0, daysBetween(today, dueOn))
  const daysHint =
    none !== null ? none : dueOn === null ? "Sin fecha de entrega" : dueOn < today ? `El plazo venció el ${dayOfMonth(dueOn)}` : `Entrega hasta el ${dayOfMonth(dueOn)}`
  return [
    {
      key: "progress",
      label: "Avance del proceso",
      value: counts.total === 0 ? 0 : Math.round((counts.approved * 100) / counts.total),
      suffix: "%",
      hint: none ?? `${counts.approved} de ${counts.total} sílabos aprobados`,
    },
    { key: "days_left", label: "Días para la entrega", value: days, suffix: "días", hint: daysHint },
    { key: "not_started", label: "Sílabos sin iniciar", value: counts.notStarted, suffix: null, hint: "Docentes que todavía no empiezan" },
  ]
}
