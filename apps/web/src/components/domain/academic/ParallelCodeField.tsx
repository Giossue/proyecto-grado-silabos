"use client"

import { useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PARALLEL_CODE_LENGTH } from "@silabos/shared/schemas/academic"

const OTHER = "__otro"

type ParallelCodeFieldProps = {
  value: string
  choices: string[]
  label: string
  id?: string
  invalid?: boolean
  onChange: (value: string) => void
  onEnter: () => void
}

const cleaned = (text: string): string => text.replace(/[^a-z0-9]/gi, "").toUpperCase()

export function ParallelCodeField({ value, choices, label, id, invalid = false, onChange, onEnter }: ParallelCodeFieldProps) {
  const [writing, setWriting] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const choose = (chosen: string): void => {
    setWriting(chosen === OTHER)
    onChange(chosen === OTHER ? "" : chosen)
  }
  const focusBox = (event: Event): void => {
    if (!box.current) return
    event.preventDefault()
    box.current.focus()
  }

  return (
    <div className="flex min-w-28 flex-col gap-2">
      <Select value={writing ? OTHER : value} onValueChange={choose}>
        <SelectTrigger id={writing ? undefined : id} className="min-w-28" aria-label={label} aria-invalid={(invalid && !writing) || undefined}>
          <SelectValue placeholder="Elija el paralelo" />
        </SelectTrigger>
        <SelectContent onCloseAutoFocus={focusBox}>
          <SelectGroup>
            {choices.length === 0 ? <SelectLabel>No quedan letras libres</SelectLabel> : null}
            {choices.map((choice) => (
              <SelectItem key={choice} value={choice}>
                {choice}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectSeparator />
          <SelectItem value={OTHER}>Otro</SelectItem>
        </SelectContent>
      </Select>
      {writing ? (
        <Input
          ref={box}
          id={id}
          value={value}
          autoComplete="off"
          maxLength={PARALLEL_CODE_LENGTH}
          placeholder="Ej. E"
          className="w-28"
          aria-label={`${label}: escríbalo`}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(cleaned(event.target.value))}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            onEnter()
          }}
        />
      ) : null}
    </div>
  )
}
