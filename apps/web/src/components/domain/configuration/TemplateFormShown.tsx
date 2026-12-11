"use client"

import { CornerDownRight, Plus } from "lucide-react"
import type { TemplateField } from "@/api/template"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { conditionSources, type ConditionSource } from "@/lib/responseConditions"
import type { ResponseOption } from "@silabos/shared/lib/responseKinds"

type TemplateFormShownProps = {
  draft: TemplateDraft
  sectionId: string
  field: TemplateField
  option: ResponseOption
  onCreated: (id: string) => void
}

const follows = (field: TemplateField, source: ConditionSource): boolean => source.id !== null && field.show_if?.response === source.id
const optionsOf = (field: TemplateField, source: ConditionSource): string[] => (follows(field, source) ? field.show_if!.options : [])
const nameOf = (field: TemplateField): string => field.label.trim() || "Pregunta sin nombre"

export function TemplateFormShown({ draft, sectionId, field, option, onCreated }: TemplateFormShownProps) {
  const [source] = conditionSources([field])
  if (!source) return null

  const all = draft.sections.flatMap((section) => section.fields)
  const later = all.slice(all.findIndex((item) => item.id === field.id) + 1).filter((item) => item.quien_llena !== "institucional")
  const shown = later.filter((item) => optionsOf(item, source).includes(option.const))

  const toggle = (item: TemplateField, on: boolean): void => {
    const wanted = new Set(optionsOf(item, source))
    if (on) wanted.add(option.const)
    else wanted.delete(option.const)
    const options = source.options.map(({ const: key }) => key).filter((key) => wanted.has(key))
    draft.setFieldCondition(item.id, options.length > 0 ? source : null, options)
  }
  const create = (): void => {
    const fields = draft.sections.find((section) => section.id === sectionId)?.fields ?? []
    let place = fields.findIndex((item) => item.id === field.id) + 1
    while (fields[place] && follows(fields[place], source)) place++
    const response = draft.claimSource(source)
    const created = response ? draft.addField(sectionId, place, { show_if: { response, options: [option.const] } }) : null
    if (created) onCreated(created)
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-12 text-sm text-muted-foreground" data-option-shows={option.const}>
      <CornerDownRight className="size-4 shrink-0" aria-hidden="true" />
      {shown.length > 0 ? <span className="min-w-0 break-words">Muestra {shown.map((item) => `«${nameOf(item)}»`).join(", ")}</span> : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={!draft.editable} aria-label={`Elegir qué preguntas muestra «${option.title}»`}>
            {shown.length > 0 ? "Cambiar" : "Mostrar preguntas"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-(--overlay-max-height) w-80 overflow-y-auto">
          {later.length > 0 ? (
            <>
              <DropdownMenuGroup>
                {later.map((item) => (
                  <DropdownMenuCheckboxItem key={item.id} checked={shown.includes(item)} onCheckedChange={(on) => toggle(item, on)} onSelect={(event) => event.preventDefault()}>
                    <span className="truncate">{nameOf(item)}</span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem onSelect={create}>
            <Plus aria-hidden="true" />
            Nueva pregunta
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
