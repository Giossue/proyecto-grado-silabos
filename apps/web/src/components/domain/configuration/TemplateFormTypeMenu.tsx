"use client"

import { ChevronDown } from "lucide-react"
import { Fragment, useRef } from "react"
import { choosable, hasOptions, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type TemplateFormTypeMenuProps = {
  value: QuestionType
  disabled?: boolean
  onChoose: (type: QuestionType) => void
}

const MENU_TYPES = ["corta", "parrafo", "lista", "desplegable", "casillas", "numero", "fecha", "tabla"].map((id) => QUESTION_TYPES.find((type) => type.id === id)!)
const shownId = (id: string): string => (id === "tabla-fija" || id === "tabla-filas" ? "tabla" : id === "opciones" ? "desplegable" : id)

export function TemplateFormTypeMenu({ value, disabled = false, onChoose }: TemplateFormTypeMenuProps) {
  const trigger = useRef<HTMLButtonElement | null>(null)
  const chosen = useRef<QuestionType | null>(null)
  const choose = (id: string): void => {
    if (shownId(value.id) === id) return
    const type = QUESTION_TYPES.find((item) => item.id === id)
    if (!type || type.id === value.id || !choosable(type)) return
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
        <Button ref={trigger} type="button" variant="outline" className="w-full justify-between sm:w-60" aria-label={`Tipo de pregunta: ${value.label}`} disabled={disabled} data-card-type>
          <span className="truncate">{value.label}</span>
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={focusOptions}>
        <DropdownMenuRadioGroup value={shownId(value.id)} onValueChange={choose}>
          {MENU_TYPES.map((type, index) => (
            <Fragment key={type.id}>
              {index > 0 && MENU_TYPES[index - 1]!.group !== type.group ? <DropdownMenuSeparator /> : null}
              <DropdownMenuRadioItem value={shownId(type.id)} disabled={!choosable(type)}>
                {type.label}
              </DropdownMenuRadioItem>
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
