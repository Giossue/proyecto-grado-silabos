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

export function TemplateFormTypeMenu({ value, disabled = false, onChoose }: TemplateFormTypeMenuProps) {
  const choose = (id: string): void => {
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
        <DropdownMenuRadioGroup value={value.id} onValueChange={choose}>
          {QUESTION_TYPES.map((type, index) => (
            <Fragment key={type.id}>
              {index > 0 && QUESTION_TYPES[index - 1]!.group !== type.group ? <DropdownMenuSeparator /> : null}
              <DropdownMenuRadioItem value={type.id} disabled={!choosable(type)}>
                {type.label}
              </DropdownMenuRadioItem>
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
