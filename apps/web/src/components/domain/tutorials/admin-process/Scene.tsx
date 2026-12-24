import { ArrowRight, CalendarPlus, CalendarRange, CircleCheck, FileText, ListChecks, Plus } from "lucide-react"
import { SceneButton, SceneChip, SceneDate, SceneFooter, SceneMark, SceneRoute, SceneTitle, SceneWindow, type Station } from "@/components/domain/tutorials/pieces"
import { formatDateDisplay } from "@/lib/dateDisplay"

export const STATIONS: Station[] = [
  { name: "Requisitos", task: "Completar", icon: ListChecks },
  { name: "Periodo", task: "Definir", icon: CalendarRange },
  { name: "Elaboración", task: "Programar", icon: CalendarPlus },
  { name: "Proceso", task: "En curso", icon: CircleCheck },
]

const REQUIREMENTS = [
  "Registrar las facultades",
  "Registrar las carreras",
  "Crear las cuentas de coordinación y de biblioteca",
  "Asignar un coordinador a cada carrera",
  "Configurar la plantilla del sílabo",
  "Subir los documentos institucionales",
]

const DATES = { starts: "2027-03-01", ends: "2027-07-30", from: "2027-03-01", due: "2027-03-26" }

const day = (date: string): string => formatDateDisplay(date, { dateStyle: "medium" })

export function AdminProcessScene() {
  return (
    <>
      <SceneRoute stations={STATIONS} />

      <SceneWindow part="setup" className="w-[34em]">
        <SceneTitle>Antes de empezar</SceneTitle>
        <div className="flex flex-col">
          {REQUIREMENTS.map((requirement) => (
            <div key={requirement} className="flex h-[2.5em] items-center gap-[0.8em] border-t-[0.08em] border-border">
              <span className="relative size-[1.7em] shrink-0 rounded-full border-[0.1em] border-input">
                <SceneMark part="requirement" className="absolute -inset-[0.1em] size-auto" />
              </span>
              {requirement}
            </div>
          ))}
        </div>
      </SceneWindow>

      <SceneWindow part="periods">
        <SceneTitle
          action={
            <SceneButton part="new-period" icon={Plus}>
              Nuevo periodo académico
            </SceneButton>
          }
        >
          Periodos académicos
        </SceneTitle>
        <div className="flex h-[11em] items-center justify-center rounded-[0.3em] border-[0.08em] border-dashed border-border text-muted-foreground">
          <CalendarRange className="size-[3em] opacity-50" />
        </div>
      </SceneWindow>

      <SceneWindow part="period-dialog" className="w-[32em] group-data-compact/stage:w-[33em]">
        <div className="flex flex-col gap-[0.3em]">
          <SceneTitle>Periodo académico</SceneTitle>
          <span className="text-[0.95em] text-muted-foreground">Defina el inicio y el fin de clases</span>
        </div>
        <div className="flex gap-[1em]">
          <SceneDate part="period-date" label="Inicio de clases" value={day(DATES.starts)} />
          <SceneDate part="period-date" label="Fin de clases" value={day(DATES.ends)} />
        </div>
        <SceneFooter>
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="period-next">
            Siguiente
            <ArrowRight className="size-[1.1em]" />
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="process-dialog" className="w-[32em] group-data-compact/stage:w-[33em]">
        <div className="flex flex-col gap-[0.3em]">
          <SceneTitle>Elaboración de sílabos</SceneTitle>
          <span className="text-[0.95em] text-muted-foreground">Fechas dentro del periodo académico</span>
        </div>
        <div className="flex gap-[1em]">
          <SceneDate part="process-date" label="Inicio de la elaboración" value={day(DATES.from)} />
          <SceneDate part="process-date" label="Fecha límite de entrega" value={day(DATES.due)} />
        </div>
        <SceneFooter>
          <SceneButton outline>Atrás</SceneButton>
          <SceneButton part="open-process" icon={CalendarPlus}>
            Abrir proceso de sílabos
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="running">
        <div className="flex flex-col gap-[0.5em]">
          <SceneTitle action={<SceneChip tone="success">En curso</SceneChip>}>Elaboración de sílabos</SceneTitle>
          <span className="text-muted-foreground">
            {day(DATES.from)} → {day(DATES.due)}
          </span>
        </div>
        <div className="h-[0.7em] overflow-hidden rounded-full bg-muted">
          <span data-part="progress" className="block h-full w-[12%] origin-left rounded-full bg-primary" />
        </div>
        <div className="grid grid-cols-3 gap-[0.8em]">
          {["Algoritmos", "Anatomía", "Contabilidad", "Redes", "Pedagogía", "Derecho civil"].map((subject) => (
            <div key={subject} data-part="created" className="invisible flex flex-col gap-[0.5em] rounded-[0.3em] border-[0.08em] border-border p-[0.7em]">
              <span className="flex items-center gap-[0.4em] font-medium whitespace-nowrap">
                <FileText className="size-[1.1em] shrink-0 text-muted-foreground" />
                {subject}
              </span>
              <SceneChip tone="neutral">Sin iniciar</SceneChip>
            </div>
          ))}
        </div>
      </SceneWindow>
    </>
  )
}
