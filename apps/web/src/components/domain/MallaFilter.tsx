"use client"

import { useQuery } from "@tanstack/react-query"
import { mallaLabel } from "@/components/domain/academic/curriculum/MallaToolbar"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { mallasQuery } from "@/queries/careerAcademics"

export type MallaOption = { value: string; label: string }

export function useMallaOptions(): MallaOption[] {
  const { data } = useQuery(mallasQuery())
  return (data ?? []).map((malla) => ({ value: malla.id, label: mallaLabel(malla) }))
}

type MallaFilterProps = { value: string; options: readonly MallaOption[]; inputId: string; onChange: (value: string) => void }

export function MallaFilter({ value, options, inputId, onChange }: MallaFilterProps) {
  return (
    <Field>
      <FieldLabel htmlFor={inputId} className="sr-only">
        Malla
      </FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={inputId}>
          <SelectValue placeholder="Todas las mallas" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">Todas las mallas</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}
