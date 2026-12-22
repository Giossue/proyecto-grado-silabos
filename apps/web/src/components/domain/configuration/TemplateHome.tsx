import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export type TemplateChoice = "formulario" | "formato"

type Choice = { id: TemplateChoice; title: string; text: string; image: string; tour: string }

const CHOICES: Choice[] = [
  { id: "formulario", title: "Formulario", text: "Lo que responde el docente", image: "/plantilla/formulario.svg", tour: "template-form" },
  { id: "formato", title: "Formato", text: "Cómo sale impreso", image: "/plantilla/formato.svg", tour: "template-format" },
]
const GRID = "mx-auto grid w-full max-w-3xl gap-4 sm:grid-cols-2"
const HEIGHT = "h-72"

export function TemplateHome({ onChoose }: { onChoose: (choice: TemplateChoice) => void }) {
  return (
    <div className={GRID} data-template-home>
      {CHOICES.map(({ id, title, text, image, tour }) => (
        <Button key={id} type="button" variant="outline" className={`${HEIGHT} flex-col gap-5 p-6 whitespace-normal group transition-[border-color,box-shadow] duration-250 hover:border-navbar-border hover:bg-card hover:ring-2 hover:ring-navbar-border/15`} data-template-choice={id} data-tour={tour} onClick={() => onChoose(id)}>
          <Image src={image} width={240} height={160} unoptimized alt="" className="h-40 w-full object-contain transition-transform duration-250 group-hover:-translate-y-1 group-hover:scale-108" />
          <span className="flex flex-col gap-1">
            <span className="text-lg font-semibold transition-colors duration-250 group-hover:text-navbar-border">{title}</span>
            <span className="text-sm font-normal text-muted-foreground transition-colors duration-250 group-hover:text-primary-readable">{text}</span>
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
