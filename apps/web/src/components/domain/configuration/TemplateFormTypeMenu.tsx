"use client"

import { AlignLeft, Calendar, ChevronDown, CircleChevronDown, Clock, Hash, List, ListTree, SlidersHorizontal, SquareCheck, Table, TextCursorInput, type LucideIcon } from "lucide-react"
import { Fragment, useRef } from "react"
import { hasOptions, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type TemplateFormTypeMenuProps = {
  value: QuestionType
  disabled?: boolean
  onChoose: (type: QuestionType) => void
}

export const TYPE_ICONS: Record<string, LucideIcon> = { corta: TextCursorInput, parrafo: AlignLeft, lista: List, desplegable: CircleChevronDown, casillas: SquareCheck, opciones: ListTree, numero: Hash, escala: SlidersHorizontal, fecha: Calendar, hora: Clock, tabla: Table }
const MENU_TYPES = ["corta", "parrafo", "lista", "desplegable", "casillas", "numero", "escala", "fecha", "hora", "tabla"].map((id) => QUESTION_TYPES.find((type) => type.id === id)!)

function TypeName({ type }: { type: QuestionType }) {
  const Icon = TYPE_ICONS[type.id]
  return (
    <span className="flex min-w-0 items-center gap-2">
      {Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
      <span className="truncate">{type.label}</span>
    </span>
  )
}

export function TemplateFormTypeMenu({ value, disabled = false, onChoose }: TemplateFormTypeMenuProps) {
  const trigger = useRef<HTMLButtonElement | null>(null)
  const chosen = useRef<QuestionType | null>(null)
  const choose = (wanted: string): void => {
    const type = QUESTION_TYPES.find((item) => item.id === wanted)
    if (!type || type.id === value.id) return
    chosen.current = type
    onChoose(type)
  }
  const focusOptions = (event: Event): void => {
    const type = chosen.current
    chosen.current = null
    const first = type && hasOptions(type) ? trigger.current?.closest("[data-field-card]")?.querySelector<HTMLInputElement>("[data-card-options] input") : null
    if (!first) return
    event.preventDefault()
    first.focus()
    first.select()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} type="button" variant="outline" className="w-full justify-between sm:w-60" aria-label={`Tipo de respuesta: ${value.label}`} disabled={disabled} data-card-type>
          <TypeName type={value} />
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={focusOptions}>
        <DropdownMenuRadioGroup value={value.id === "opciones" ? "desplegable" : value.id} onValueChange={choose}>
          {MENU_TYPES.map((type, index) => (
            <Fragment key={type.id}>
              {index > 0 && MENU_TYPES[index - 1]!.group !== type.group ? <DropdownMenuSeparator /> : null}
              <DropdownMenuRadioItem value={type.id}><TypeName type={type} /></DropdownMenuRadioItem>
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
