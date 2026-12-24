import { FileSignature, Inbox, MessageSquarePlus, MessageSquareText, PencilLine, Send, Undo2 } from "lucide-react"
import { SceneBars, SceneButton, SceneField, SceneFooter, SceneHeader, SceneMark, SceneRoute, SceneStatus, SceneTable, SceneTitle, SceneTyped, SceneWindow, type Station } from "@/components/domain/tutorials/pieces"

export const STATIONS: Station[] = [
  { name: "Cola", task: "Abrir", icon: Inbox },
  { name: "Documento", task: "Comentar", icon: MessageSquarePlus },
  { name: "Corrección", task: "Solicitar", icon: Undo2 },
  { name: "Docente", task: "Corregir", icon: PencilLine },
]

const COMMENT = "Precise el nivel de contribución"
const FIELD = "Resultados de aprendizaje"

export function CoordinationCorrectionScene() {
  return (
    <>
      <SceneRoute stations={STATIONS} />

      <SceneWindow part="queue">
        <SceneTitle>Cola de revisión</SceneTitle>
        <SceneTable
          part="queue-row"
          heads={["Asignatura", "Docente", "Revisión"]}
          rows={[
            ["Algoritmos", "Ana Torres", "N.º 1"],
            ["Base de datos", "Luis Vega", "N.º 2"],
            ["Redes", "Eva Mora", "N.º 1"],
          ]}
        />
      </SceneWindow>

      <SceneWindow part="document">
        <SceneHeader
          stacked
          title="Algoritmos"
          status={<SceneStatus part="document-status" statuses={["en_coordinacion", "correccion_coordinacion"]} />}
          actions={
            <>
              <SceneButton part="request" icon={Undo2} outline>
                Solicitar corrección
              </SceneButton>
              <SceneButton icon={FileSignature}>Firmar y aprobar</SceneButton>
            </>
          }
        />
        <div className="rounded-[0.3em] bg-muted p-[0.6em]">
          <div className="flex flex-col gap-[0.7em] rounded-[0.15em] bg-card px-[1.2em] py-[0.8em] shadow-surface">
            {["Breve descripción", FIELD, "Contenidos temáticos"].map((title, index) => (
              <div key={title} className="flex items-center gap-[1em]">
                <div className="flex flex-1 flex-col gap-[0.5em]">
                  <span className="text-[0.9em] font-semibold">{title}</span>
                  <SceneBars widths={index === 1 ? ["94%", "62%"] : ["88%", "74%"]} />
                </div>
                <span data-part={`comment-${index}`} className="relative flex size-[2.2em] items-center justify-center rounded-[0.3em] border-[0.08em] border-border bg-control">
                  <MessageSquarePlus className="size-[1.2em]" />
                  {index === 1 ? <SceneMark part="commented" icon={MessageSquareText} tone="danger" className="absolute inset-0 size-full rounded-[0.3em]" /> : null}
                </span>
              </div>
            ))}
          </div>
        </div>
      </SceneWindow>

      <SceneWindow part="comment-dialog" className="w-[27em] group-data-compact/stage:w-[28em]">
        <SceneTitle>{FIELD}</SceneTitle>
        <div className="flex h-[4.4em] items-center rounded-[0.3em] border-[0.08em] border-input bg-control px-[0.9em]">
          <SceneTyped part="comment-text">{COMMENT}</SceneTyped>
        </div>
        <SceneFooter>
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="save-comment" icon={MessageSquarePlus}>
            Comentar
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="request-dialog" className="w-[29em] group-data-compact/stage:w-[30em]">
        <SceneTitle>Solicitar corrección</SceneTitle>
        <div className="flex flex-col gap-[0.3em] rounded-[0.3em] border-[0.08em] border-border px-[0.9em] py-[0.7em]">
          <span className="text-[0.95em] font-semibold">{FIELD}</span>
          <span>{COMMENT}</span>
        </div>
        <div className="flex h-[3.4em] items-center rounded-[0.3em] border-[0.08em] border-input bg-control px-[0.9em] text-muted-foreground">Escriba una nota general (opcional)</div>
        <SceneFooter>
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="confirm-request" icon={Undo2}>
            Solicitar corrección
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="answer">
        <SceneHeader title="Algoritmos" status={<SceneStatus part="answer-status" statuses={["correccion_coordinacion", "en_coordinacion"]} />} />
        <div data-part="answer-comment" className="invisible flex items-center gap-[0.7em] rounded-[0.3em] bg-destructive-soft px-[0.9em] py-[0.6em] text-destructive-soft-foreground">
          <MessageSquareText className="size-[1.3em] shrink-0" />
          {COMMENT}
        </div>
        <SceneField label={FIELD} required className="h-[3.4em]">
          <SceneTyped part="answer-text">Contribución alta al perfil de egreso</SceneTyped>
        </SceneField>
        <SceneFooter>
          <SceneButton part="resend" icon={Send}>
            Enviar
          </SceneButton>
        </SceneFooter>
      </SceneWindow>
    </>
  )
}
