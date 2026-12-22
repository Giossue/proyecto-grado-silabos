"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TEXT_RULES, TEXT_RULE_MESSAGE_LENGTH, TEXT_RULE_VALUE_LENGTH, textRuleProblem, type ResponseSettings } from "@silabos/shared/lib/responseKinds"

type TemplateFormTextRuleProps = {
  settings: ResponseSettings
  disabled: boolean
  onChange: (change: Pick<ResponseSettings, "textRule" | "textValue" | "textMessage">) => void
  onRemove: () => void
}

const HINTS = { text: "Texto", number: "Cantidad de caracteres", pattern: "Expresión regular", none: "" }

export function TemplateFormTextRule({ settings, disabled, onChange, onRemove }: TemplateFormTextRuleProps) {
  const rule = TEXT_RULES.find((item) => item.id === settings.textRule)
  const problem = settings.textRule ? textRuleProblem(settings.textRule, settings.textValue) : null

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Validación de la respuesta" data-card-validation>
      <Select value={settings.textRule ?? ""} disabled={disabled} onValueChange={(value) => onChange({ textRule: value, textValue: "", textMessage: settings.textMessage })}>
        <SelectTrigger className="w-64 max-w-full" aria-label="Regla de la respuesta" data-validation-rule>
          <SelectValue placeholder="Elija una regla" />
        </SelectTrigger>
        <SelectContent>
          {TEXT_RULES.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {rule && rule.takes !== "none" ? (
        <Input
          value={settings.textValue ?? ""}
          placeholder={HINTS[rule.takes]}
          aria-label={HINTS[rule.takes]}
          maxLength={TEXT_RULE_VALUE_LENGTH}
          disabled={disabled}
          aria-invalid={problem !== null || undefined}
          inputMode={rule.takes === "number" ? "numeric" : undefined}
          className="min-w-40 flex-1"
          data-validation-value
          onChange={(event) => onChange({ textRule: settings.textRule, textValue: event.target.value, textMessage: settings.textMessage })}
        />
      ) : null}
      {rule ? (
        <Input
          value={settings.textMessage ?? ""}
          placeholder="Mensaje de error (opcional)"
          aria-label="Mensaje de error"
          maxLength={TEXT_RULE_MESSAGE_LENGTH}
          disabled={disabled}
          className="min-w-48 flex-1"
          data-validation-message
          onChange={(event) => onChange({ textRule: settings.textRule, textValue: settings.textValue, textMessage: event.target.value })}
        />
      ) : null}
      <Button type="button" variant="outline" size="icon-sm" aria-label="Quitar la validación" disabled={disabled} data-validation-remove onClick={onRemove}>
        <X aria-hidden="true" />
      </Button>
      {problem ? <p className="w-full text-sm text-destructive-text" role="status" data-validation-problem>{problem}</p> : null}
    </div>
  )
}
