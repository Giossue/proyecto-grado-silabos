"use client"

import { ChevronDown } from "lucide-react"
import { Fragment } from "react"
import { choosable, QUESTION_TYPES, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type TemplateFormTypeMenuProps = {
  value: QuestionType
  disabled?: boolean
  onChoose: (type: QuestionType) => void
}

/** One «Tabla» in the menu: lists and fixed tables are tables too. */
/** Starting over (2026-12-09): only «Párrafo» for now; the other types come back one by one. */
const MENU_TYPES = QUESTION_TYPES.filter((type) => type.id === "corta" || type.id === "parrafo")
const shownId = (id: string): string => (id === "tabla-fija" ? "tabla" : id === "desplegable" ? "opciones" : id)

export function TemplateFormTypeMenu({ value, disabled = false, onChoose }: TemplateFormTypeMenuProps) {
  const choose = (id: string): void => {
    if (shownId(value.id) === id) return
    const type = QUESTION_TYPES.find((item) => item.id === id)
    if (type && type.id !== value.id && choosable(type)) onChoose(type)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between sm:w-60" aria-label={`Tipo de pregunta: ${value.label}`} disabled={disabled} data-card-type>
          <span className="truncate">{value.label}</span>
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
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
