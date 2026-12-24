import { BookOpen, FileSignature, Inbox, Library, TriangleAlert, Undo2 } from "lucide-react"
import { LIBRARY_COMMENT_REASONS } from "@silabos/shared/schemas/library"
import { SceneButton, SceneCheckbox, SceneChip, SceneFooter, SceneHeader, SceneMark, SceneRoute, SceneSignature, SceneStatus, SceneTable, SceneTitle, SceneWindow, type Station } from "@/components/domain/tutorials/pieces"
import { visibleStatusLabel, visibleStatusTone, type SyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"

export const STATIONS: Station[] = [
  { name: "Revisiones", task: "Abrir", icon: Inbox },
  { name: "Libros", task: "Verificar", icon: Library },
  { name: "Corrección", task: "Solicitar", icon: Undo2 },
  { name: "Bibliografía", task: "Firmar", icon: FileSignature },
]

const BOOKS = ["Introducción a los algoritmos", "Fundamentos de programación", "Estructuras de datos en Java"]
const PENDING = <SceneChip tone={visibleStatusTone("en_biblioteca")}>{visibleStatusLabel("en_biblioteca")}</SceneChip>

function Review({ part, statuses, wrong }: { part: string; statuses: SyllabusVisibleStatus[]; wrong: boolean }) {
  return (
    <SceneWindow part={part}>
      <SceneHeader
        stacked
        title="Algoritmos"
        status={<SceneStatus part={`${part}-status`} statuses={statuses} />}
        actions={
          <>
            <SceneButton part={`${part}-request`} icon={Undo2} outline>
              Solicitar corrección
            </SceneButton>
            <SceneButton part={`${part}-sign`} icon={FileSignature}>
              Firmar bibliografía
            </SceneButton>
          </>
        }
      />
      <div className="flex flex-col gap-[0.4em]">
        <div className="text-[0.95em] font-semibold">Bibliografía</div>
        {BOOKS.map((title, index) => (
          <div key={title} className="flex h-[2.3em] items-center gap-[0.8em] rounded-[0.3em] border-[0.08em] border-border px-[0.9em]">
            <BookOpen className="size-[1.3em] shrink-0 text-muted-foreground" />
            <span className="flex-1">{title}</span>
            {wrong && index === 2 ? <SceneMark part={`${part}-wrong`} icon={TriangleAlert} tone="danger" /> : <SceneMark part={`${part}-check`} />}
          </div>
        ))}
        {wrong ? null : <SceneSignature part="signature" label="Biblioteca" seed={2} className="self-end" />}
      </div>
    </SceneWindow>
  )
}

export function LibraryVerificationScene() {
  return (
    <>
      <SceneRoute stations={STATIONS} />

      <SceneWindow part="queue">
        <SceneTitle>Revisiones de biblioteca</SceneTitle>
        <SceneTable
          part="queue-row"
          heads={["Asignatura", "Carrera", "Estado"]}
          rows={[
            ["Algoritmos", "Software", PENDING],
            ["Anatomía", "Enfermería", PENDING],
            ["Contabilidad", "Auditoría", PENDING],
          ]}
        />
      </SceneWindow>

      <Review part="books" statuses={["en_biblioteca", "correccion_biblioteca"]} wrong />

      <SceneWindow part="request-dialog" className="w-[31em]">
        <SceneTitle>Solicitar corrección</SceneTitle>
        <div className="flex flex-col gap-[0.7em]">
          <SceneCheckbox part="wrong-book">3. {BOOKS[2]}</SceneCheckbox>
          <div className="flex flex-col gap-[0.6em] pl-[1.9em]">
            <SceneCheckbox part="reason">{LIBRARY_COMMENT_REASONS.edicion_desactualizada}</SceneCheckbox>
            <SceneCheckbox part="reason-off">{LIBRARY_COMMENT_REASONS.datos_incompletos}</SceneCheckbox>
            <SceneCheckbox part="reason-off">{LIBRARY_COMMENT_REASONS.isbn_incorrecto}</SceneCheckbox>
          </div>
        </div>
        <SceneFooter>
          <SceneButton outline>Cancelar</SceneButton>
          <SceneButton part="confirm-request" icon={Undo2} destructive>
            Solicitar corrección
          </SceneButton>
        </SceneFooter>
      </SceneWindow>

      <Review part="verified" statuses={["en_biblioteca", "pendiente_firma_docente"]} wrong={false} />
    </>
  )
}
