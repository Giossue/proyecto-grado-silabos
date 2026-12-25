"use client"

import { RotateCcw } from "lucide-react"
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, type AssistantInstructions, type InstructionPart } from "@silabos/shared/lib/assistantInstructions"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { DISPLAY_LOCALE } from "@/lib/dateDisplay"

type InstructionPartsProps = {
  parts: ReadonlyArray<{ clave: InstructionPart; nombre: string; ayuda: string }>
  instructions: AssistantInstructions
  error: string | null
  onChange: (part: InstructionPart, text: string) => void
}

/** Cada parte se abre en su sitio; el cuadro crece con el texto para poder leerlo entero. */
export function InstructionParts({ parts, instructions, error, onChange }: InstructionPartsProps) {
  return (
    <div className="flex flex-col gap-2">
      <Accordion type="single" collapsible className="rounded-lg border px-4">
        {parts.map(({ clave, nombre, ayuda }) => {
          const text = instructions[clave]
          const original = text === DEFAULT_INSTRUCTIONS[clave]
          return (
            <AccordionItem key={clave} value={clave}>
              <AccordionTrigger className="group/part items-center hover:no-underline" data-instruction-part={clave}>
                <span className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="group-hover/part:underline">{nombre}</span>
                  {original ? null : <Badge variant="secondary">Modificada</Badge>}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-4">
                <Field>
                  <FieldDescription id={`settings-instruction-${clave}-help`}>{ayuda}</FieldDescription>
                  <Textarea
                    id={`settings-instruction-${clave}`}
                    aria-label={nombre}
                    aria-describedby={`settings-instruction-${clave}-help`}
                    value={text}
                    maxLength={INSTRUCTION_MAX}
                    spellCheck={false}
                    className="max-h-[60dvh] min-h-32 resize-none"
                    onChange={(event) => onChange(clave, event.target.value)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {text.length.toLocaleString(DISPLAY_LOCALE)} de {INSTRUCTION_MAX.toLocaleString(DISPLAY_LOCALE)} caracteres
                    </span>
                    <Button type="button" variant="outline" size="sm" disabled={original} onClick={() => onChange(clave, DEFAULT_INSTRUCTIONS[clave])}>
                      <RotateCcw data-icon="inline-start" aria-hidden="true" />
                      Restaurar el original
                    </Button>
                  </div>
                </Field>
              </AccordionContent>
            </AccordionItem>
          )
        })}
      </Accordion>
      {error ? <FieldError errors={[error]} /> : null}
    </div>
  )
}
