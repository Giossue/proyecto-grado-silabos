"use client"

import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export const statusMatches = (active: boolean, value: string): boolean => (value === "active" ? active : !active)

export function CatalogStatusFilter({ id, value, onChange }: { id: string; value: string | undefined; onChange: (value: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id} className="sr-only">
        Estado
      </FieldLabel>
      <Select value={value ?? "all"} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Todos los estados" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">Todos los estados</SelectItem>
            <SelectItem value="active">Activa</SelectItem>
            <SelectItem value="inactive">Inactiva</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}
