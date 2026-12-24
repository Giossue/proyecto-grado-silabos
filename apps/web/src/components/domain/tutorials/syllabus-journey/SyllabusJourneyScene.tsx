import { BookOpen, Check, ClipboardCheck, Download, FileKey, FileSignature, Library, PencilLine, Send, Undo2 } from "lucide-react"
import type { ReactNode } from "react"
import { SceneBars, SceneButton, SceneFooter, SceneHeader, ScenePaper, SceneRoute, SceneSignature, SceneStatus, SceneSteps, SceneWindow, type Station } from "@/components/domain/tutorials/pieces"
import { cn } from "@/lib/utils"

const SUBJECT = "Algoritmos"

export const STATIONS: Station[] = [
  { name: "Docente", task: "Elabora", icon: PencilLine },
  { name: "Coordinación", task: "Revisa", icon: ClipboardCheck },
  { name: "Biblioteca", task: "Verifica", icon: Library },
  { name: "Docente", task: "Firma", icon: FileSignature },
]

const BOOKS = [
  { title: "Introducción a los algoritmos", author: "Cormen, T." },
  { title: "Fundamentos de programación", author: "Joyanes, L." },
  { title: "Estructuras de datos en Java", author: "Weiss, M." },
]

const CONFETTI = ["bg-sidebar-indicator", "bg-warning", "bg-chart-2", "bg-success"]

function Section({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return (
    <div data-part="section" className={cn("col-start-1 row-start-1 flex flex-col gap-[0.5em]", !first && "invisible")}>
      <div className="text-[0.95em] font-semibold">{title}</div>
      <div className="flex h-[6em] flex-col justify-center gap-[0.6em] rounded-[0.3em] border-[0.08em] border-input bg-control px-[1em]">{children}</div>
    </div>
  )
}

function Week({ number, width }: { number: number; width: string }) {
  return (
    <div className="flex items-center gap-[1em] text-[0.85em] text-muted-foreground">
      <span className="shrink-0 whitespace-nowrap">Semana {number}</span>
      <span data-part="week" className="h-[0.6em] origin-left rounded-full bg-chart-2" style={{ width }} />
    </div>
  )
}

function Grade({ height }: { height: string }) {
  return <span data-part="grade" className="w-[3em] origin-bottom rounded-t-[0.2em] bg-chart-2" style={{ height }} />
}

function Checked({ part, className }: { part: string; className?: string }) {
  return (
    <span data-part={part} className={cn("invisible flex size-[1.7em] shrink-0 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground", className)}>
      <Check className="size-[1.1em]" strokeWidth={3} />
    </span>
  )
}

export function SyllabusJourneyScene() {
  return (
    <>
      <SceneRoute stations={STATIONS} />

      <SceneWindow part="draft">
        <SceneHeader
          title={SUBJECT}
          status={<SceneStatus part="draft-status" statuses={["borrador", "en_coordinacion"]} />}
        />
        <SceneSteps part="step" count={4} />
        <div className="grid">
          <Section title="Resultados de aprendizaje" first>
            <span data-part="typed" className="w-fit whitespace-nowrap">Analiza la eficiencia de un algoritmo</span>
            <span data-part="typed" className="w-fit whitespace-nowrap">y elige el adecuado para cada caso</span>
          </Section>
          <Section title="Contenidos temáticos">
            <Week number={1} width="58%" />
            <Week number={2} width="72%" />
            <Week number={3} width="46%" />
          </Section>
          <Section title="Evaluación de los aprendizajes">
            <div className="flex h-[4.6em] items-end justify-center gap-[1.4em] border-b-[0.08em] border-input">
              <Grade height="45%" />
              <Grade height="70%" />
              <Grade height="58%" />
              <Grade height="95%" />
            </div>
          </Section>
          <Section title="Bibliografía">
            {BOOKS.slice(0, 2).map((book) => (
              <div key={book.title} data-part="draft-book" className="flex items-center gap-[0.7em]">
                <BookOpen className="size-[1.2em] shrink-0 text-muted-foreground" />
                <span className="text-[0.95em] whitespace-nowrap">{book.title}</span>
              </div>
            ))}
          </Section>
        </div>
        <SceneFooter>
          <SceneButton part="send" icon={Send}>
            Enviar
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <SceneWindow part="review">
        <SceneHeader
          stacked
          title={SUBJECT}
          status={<SceneStatus part="review-status" statuses={["en_coordinacion", "en_biblioteca"]} />}
          actions={
            <>
              <SceneButton icon={Undo2} outline>
                Solicitar corrección
              </SceneButton>
              <SceneButton part="approve" icon={FileSignature}>
                Firmar y aprobar
              </SceneButton>
            </>
          }
        />
        <div className="relative flex justify-center overflow-hidden rounded-[0.3em] bg-muted p-[0.8em]">
          <div className="relative flex w-full gap-[1.5em] overflow-hidden rounded-[0.15em] bg-card px-[1.2em] py-[1em] shadow-surface">
            <div className="relative flex flex-1 flex-col gap-[0.8em]">
              <span data-part="scan" className="invisible absolute -inset-x-[0.6em] top-0 h-[3.2em] rounded-[0.3em] bg-info/20" />
              {[["94%", "78%"], ["88%", "96%"], ["92%", "64%"]].map((widths, index) => (
                <div key={index} data-part="review-block" className="relative flex items-center gap-[1em]">
                  <SceneBars widths={["38%", ...widths]} className="flex-1" />
                  <Checked part="review-check" />
                </div>
              ))}
            </div>
            <SceneSignature part="review-signature" label="Coordinación" className="self-end" />
          </div>
        </div>
      </SceneWindow>

      <SceneWindow part="library">
        <SceneHeader
          title={SUBJECT}
          status={<SceneStatus part="library-status" statuses={["en_biblioteca", "pendiente_firma_docente"]} />}
          actions={
            <SceneButton part="sign-library" icon={FileSignature}>
              Firmar bibliografía
            </SceneButton>
          }
        />
        <div className="flex flex-col gap-[0.4em]">
          <div className="text-[0.95em] font-semibold">Bibliografía</div>
          {BOOKS.map((book) => (
            <div key={book.title} data-part="book" className="flex h-[2.2em] items-center group-data-compact/stage:h-[2.8em] gap-[0.8em] rounded-[0.3em] border-[0.08em] border-border px-[0.9em]">
              <BookOpen className="size-[1.3em] shrink-0 text-muted-foreground" />
              <span className="flex-1 truncate">
                {book.title} <span className="text-[0.9em] text-muted-foreground">· {book.author}</span>
              </span>
              <Checked part="book-check" />
            </div>
          ))}
          <SceneSignature part="library-signature" label="Biblioteca" seed={2} className="self-end" />
        </div>
      </SceneWindow>

      <SceneWindow part="signing" className="w-[28em] group-data-compact/stage:w-[30em]">
        <div className="font-heading text-[1.25em] font-semibold">Firmar y finalizar</div>
        <div className="flex flex-col gap-[0.45em]">
          <div className="text-[0.9em] font-medium">Archivo de firma (.p12 o .pfx)</div>
          <div className="flex h-[3.4em] items-center justify-center rounded-[0.3em] border-[0.12em] border-dashed border-input bg-muted/40">
            <span data-part="certificate" className="invisible inline-flex items-center gap-[0.5em] rounded-[0.3em] bg-card px-[0.8em] py-[0.4em] shadow-surface">
              <FileKey className="size-[1.3em] text-primary-readable" />
              firma.p12
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-[0.45em]">
          <div className="text-[0.9em] font-medium">Clave de la firma</div>
          <div className="flex h-[2.4em] items-center gap-[0.45em] rounded-[0.3em] border-[0.08em] border-input px-[0.9em]">
            {Array.from({ length: 8 }, (_, index) => (
              <span key={index} data-part="key" className="invisible size-[0.55em] rounded-full bg-foreground" />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-[0.6em]">
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="finish" icon={FileSignature}>
            Firmar y finalizar
          </SceneButton>
        </div>
      </SceneWindow>

      <SceneWindow part="approved">
        <SceneHeader title={SUBJECT} status={<SceneStatus part="approved-status" statuses={["aprobado"]} />} actions={<SceneButton icon={Download}>Descargar</SceneButton>} />
        <div className="flex justify-center rounded-[0.3em] bg-muted p-[0.8em]">
          <div className="relative flex w-full flex-col gap-[1.1em] rounded-[0.15em] bg-card p-[1.3em] shadow-surface">
            <SceneBars widths={["34%", "96%", "90%", "72%"]} />
            <div className="flex justify-between">
              <SceneSignature column part="final-signature-0" label="Docente" seed={3} />
              <SceneSignature column part="final-signature-1" label="Coordinación" />
              <SceneSignature column part="final-signature-2" label="Biblioteca" seed={2} />
            </div>
            <span data-part="seal" className="invisible absolute -top-[1.6em] right-[1.4em] flex size-[4.6em] items-center justify-center rounded-full bg-success text-success-foreground shadow-modal">
              <Check className="size-[2.8em]" strokeWidth={3} />
            </span>
          </div>
        </div>
      </SceneWindow>

      <ScenePaper />

      {Array.from({ length: 16 }, (_, index) => (
        <span key={index} data-part="confetti" className={cn("invisible absolute top-[60%] left-1/2 size-[0.7em] rounded-[0.1em]", CONFETTI[index % CONFETTI.length])} />
      ))}
    </>
  )
}
