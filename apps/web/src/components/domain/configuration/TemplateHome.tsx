import { ClipboardList, Eye, FileText, Printer, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export type TemplateChoice = "formulario" | "documento" | "docente" | "formato"

type Choice = { id: TemplateChoice; title: string; text: string; Icon: LucideIcon; tour: string; edits?: boolean }

const CHOICES: Choice[] = [
  { id: "formulario", title: "Editar formulario", text: "Lo que responde el docente", Icon: ClipboardList, tour: "template-form", edits: true },
  { id: "documento", title: "Editar documento", text: "La hoja del sílabo", Icon: FileText, tour: "template-document", edits: true },
  { id: "docente", title: "Ver como docente", text: "Cómo lo llena el docente", Icon: Eye, tour: "template-teacher-view" },
  { id: "formato", title: "Ver formato", text: "Cómo sale impreso", Icon: Printer, tour: "template-format" },
]
const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
const HEIGHT = "h-52"

export function TemplateHome({ locked = false, onChoose }: { locked?: boolean; onChoose: (choice: TemplateChoice) => void }) {
  return (
    <div className={GRID} data-template-home>
      {CHOICES.map(({ id, title, text, Icon, tour, edits }) => (
        <Button key={id} type="button" variant="outline" className={`${HEIGHT} flex-col gap-4 p-6 whitespace-normal`} disabled={locked && edits} data-template-choice={id} data-tour={tour} onClick={() => onChoose(id)}>
          <Icon className="size-10 text-primary" aria-hidden="true" />
          <span className="flex flex-col gap-1">
            <span className="text-base font-semibold">{title}</span>
            <span className="text-sm font-normal text-muted-foreground">{text}</span>
          </span>
        </Button>
      ))}
    </div>
  )
}

export function TemplateHomeSkeleton() {
  return (
    <div className={GRID} data-skeleton="template-home" aria-busy="true">
      {CHOICES.map(({ id }) => <Skeleton key={id} className={HEIGHT} />)}
    </div>
  )
}
