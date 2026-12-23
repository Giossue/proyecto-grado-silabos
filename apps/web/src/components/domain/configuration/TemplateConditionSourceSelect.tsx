"use client"

import { Check, ChevronDown } from "lucide-react"
import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { normalizeSearch } from "@/composables/useClientFilter"
import { conditionSourceKey, type ConditionSource } from "@/lib/responseConditions"
import { cn } from "@/lib/utils"

type TemplateConditionSourceSelectProps = {
  groups: Array<{ title: string; items: ConditionSource[] }>
  value: string
  disabled?: boolean
  invalid?: boolean
  onValueChange: (key: string) => void
}

const matches = (_value: string, search: string, keywords?: string[]): number => (normalizeSearch((keywords ?? []).join(" ")).includes(normalizeSearch(search.trim())) ? 1 : 0)

export function TemplateConditionSourceSelect({ groups, value, disabled, invalid, onValueChange }: TemplateConditionSourceSelectProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const chosen = groups.flatMap(({ items }) => items).find((source) => conditionSourceKey(source) === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label="Pregunta o dato"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn("max-w-full min-w-48 justify-between border-input font-normal", !chosen && "text-muted-foreground")}
          data-condition-source
        >
          <span className="min-w-0 truncate">{chosen?.label ?? "Elija una pregunta o un dato"}</span>
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 min-w-(--radix-popover-trigger-width) p-0">
        <Command filter={matches}>
          <CommandInput placeholder="Buscar" aria-label="Buscar una pregunta o un dato" />
          <CommandList id={listId} aria-label="Pregunta o dato">
            <CommandEmpty>
              <span role="status">Sin resultados</span>
            </CommandEmpty>
            {groups.map(({ title, items }) => (
              <CommandGroup key={title} heading={title}>
                {items.map((source) => {
                  const key = conditionSourceKey(source)
                  return (
                    <CommandItem
                      key={key}
                      value={key}
                      keywords={[source.label]}
                      onSelect={() => {
                        setOpen(false)
                        if (key !== value) onValueChange(key)
                      }}
                    >
                      {source.label}
                      {key === value ? <Check className="ml-auto" aria-hidden="true" /> : null}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
