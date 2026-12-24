import { ArrowRight, ListPlus, PencilLine, SaveCheck, Send, LayoutGrid } from "lucide-react"
import { SceneButton, SceneChip, SceneField, SceneFooter, SceneHeader, SceneRoute, SceneStatus, SceneSteps, SceneTitle, SceneTyped, SceneWindow, type Station } from "@/components/domain/tutorials/pieces"

export const STATIONS: Station[] = [
  { name: "Mis sílabos", task: "Abrir", icon: LayoutGrid },
  { name: "Secciones", task: "Responder", icon: PencilLine },
  { name: "Opciones", task: "Insertar", icon: ListPlus },
  { name: "Envío", task: "Confirmar", icon: Send },
]

const CARDS = [
  { subject: "Algoritmos", parallel: "Paralelo A", state: "Sin iniciar", tone: "neutral", pending: true },
  { subject: "Base de datos", parallel: "Paralelo B", state: "Aprobado", tone: "success", pending: false },
] as const

function Saved({ part }: { part: string }) {
  return (
    <span data-part={part} className="invisible inline-flex items-center gap-[0.35em] text-[0.85em] text-muted-foreground">
      <SaveCheck className="size-[1.2em]" />
      Guardado
    </span>
  )
}

export function TeacherSyllabusScene() {
  return (
    <>
      <SceneRoute stations={STATIONS} />

      <SceneWindow part="cards">
        <SceneTitle>Mis sílabos</SceneTitle>
        <div className="grid grid-cols-2 gap-[1em]">
          {CARDS.map((card, index) => (
            <div key={card.subject} data-part={`card-${index}`} className="relative flex flex-col gap-[0.4em] rounded-[0.4em] border-[0.1em] border-border bg-card p-[1em] shadow-surface">
              {card.pending ? <span className="absolute top-[1em] right-[1em] size-[0.6em] rounded-full bg-destructive" /> : null}
              <span className="font-heading text-[1.1em] font-medium">{card.subject}</span>
              <span className="text-[0.9em] text-muted-foreground">{card.parallel}</span>
              <span className="mt-[1.4em] flex items-center justify-between">
                <SceneChip tone={card.tone}>{card.state}</SceneChip>
                <ArrowRight className="size-[1.1em] text-muted-foreground" />
              </span>
            </div>
          ))}
        </div>
      </SceneWindow>

      <SceneWindow part="form">
        <SceneHeader title="Algoritmos" status={<SceneStatus part="form-status" statuses={["borrador"]} />} />
        <SceneSteps part="form-step" count={4} />
        <SceneField label="Breve descripción" required aside={<Saved part="form-saved" />}>
          <SceneTyped part="form-typed">Introduce el diseño y el análisis de</SceneTyped>
          <SceneTyped part="form-typed">algoritmos para resolver problemas</SceneTyped>
        </SceneField>
        <SceneFooter>
          <SceneButton part="next" outline>
            Siguiente
            <ArrowRight className="size-[1.1em]" />
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="options">
        <SceneHeader title="Algoritmos" status={<SceneStatus part="options-status" statuses={["borrador"]} />} />
        <SceneSteps part="options-step" count={4} done={1} />
        <div className="relative">
          <SceneField
            label="Resultados de aprendizaje"
            required
            aside={
              <SceneButton part="options-button" icon={ListPlus} outline>
                Opciones
              </SceneButton>
            }
          >
            <span data-part="picked" className="invisible">
              Analiza la eficiencia de un algoritmo
            </span>
          </SceneField>
          <div data-part="options-menu" className="invisible absolute top-[2.6em] right-0 flex w-[22em] flex-col gap-[0.5em] rounded-[0.4em] border-[0.08em] border-border bg-popover p-[0.8em] text-popover-foreground shadow-modal">
            <span className="text-[0.8em] text-muted-foreground">Clic para pegar en el cursor</span>
            <span data-part="option" className="rounded-[0.2em]">
              Analiza la eficiencia de un algoritmo
            </span>
            <span>Diseña soluciones con recursividad</span>
          </div>
        </div>
        <SceneFooter>
          <SceneButton outline>
            Siguiente
            <ArrowRight className="size-[1.1em]" />
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="sending">
        <SceneHeader title="Algoritmos" status={<SceneStatus part="sending-status" statuses={["borrador", "en_coordinacion"]} />} />
        <SceneSteps part="sending-step" count={4} done={3} />
        <SceneField label="Bibliografía" required>
          <span>Introducción a los algoritmos</span>
          <span>Fundamentos de programación</span>
        </SceneField>
        <SceneFooter>
          <SceneButton part="submit" icon={Send}>
            Enviar
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="confirm" className="w-[25em] group-data-compact/stage:w-[27em]">
        <SceneTitle>¿Enviar a revisión?</SceneTitle>
        <span className="text-muted-foreground">El sílabo pasa a revisión. Verifique que esté completo</span>
        <SceneFooter>
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="confirm-send" icon={Send}>
            Enviar
          </SceneButton>
        </SceneFooter>
      </SceneWindow>
    </>
  )
}
