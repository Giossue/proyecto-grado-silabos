import { Check, HardDrive, Trash2 } from "lucide-react"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDateDisplay } from "@/lib/dateDisplay"

export type UnsavedText = {
  fieldId: string
  label: string
  at: number
  value: unknown
  /** La pregunta sigue en el formulario y se puede escribir en ella. */
  usable: boolean
}

/** Cómo está el sílabo al que le falta ese texto. */
export type UnsavedPlace = "abierto" | "pausado" | "enviado" | "ajeno"

const explanation = (place: UnsavedPlace, one: boolean): string => {
  if (place === "pausado") return `Se ${one ? "guardará" : "guardarán"} cuando el sílabo admita cambios`
  if (place === "abierto") return "El sílabo cambió después en otra ventana o equipo. Elija si usa lo que escribió aquí"
  const why = place === "enviado" ? "El sílabo ya no admite cambios" : "El sílabo ya no está a su cargo"
  return `${why}. Copie lo que necesite conservar antes de descartarlo`
}

type UnsavedAnswersNoticeProps = {
  texts: UnsavedText[]
  place: UnsavedPlace
  onUse: (text: UnsavedText) => void
  onDiscard: (text: UnsavedText) => void
}

export function UnsavedAnswersNotice({ texts, place, onUse, onDiscard }: UnsavedAnswersNoticeProps) {
  if (texts.length === 0) return null
  const one = texts.length === 1
  return (
    <Alert className="gap-y-2" data-unsaved-answers="">
      <HardDrive aria-hidden="true" />
      <AlertTitle>{one ? "Hay una respuesta sin guardar en este equipo" : `Hay ${texts.length} respuestas sin guardar en este equipo`}</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-3">
        <p>{explanation(place, one)}</p>
        <ul className="flex min-w-0 flex-col divide-y">
          {texts.map((text) => (
            <li key={text.fieldId} className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <p>
                <span className="font-medium">{text.label}</span> · {formatDateDisplay(new Date(text.at).toISOString())}
              </p>
              <div className="max-h-48 min-w-0 overflow-auto rounded-md border bg-background px-3 py-2">
                <FreeTextContent value={text.value} emptyText="Dejó la respuesta en blanco" />
              </div>
              {place === "pausado" ? null : (
                <div className="flex flex-wrap gap-2">
                  {text.usable ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => onUse(text)}>
                      <Check data-icon="inline-start" aria-hidden="true" />
                      Usar esta respuesta
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" variant="outline" onClick={() => onDiscard(text)}>
                    <Trash2 data-icon="inline-start" aria-hidden="true" />
                    Descartar
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
