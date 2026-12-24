import { ASSISTANT_MODELS, ASSISTANT_PROVIDER_NAMES, ASSISTANT_PROVIDERS, ASSISTANT_REASONING_NAMES, assistantChoiceFrom, assistantModelFrom, DEEPSEEK_READER, type AssistantChoice, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import type { ReactNode } from "react"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type ChoiceFieldProps = {
  id: string
  label: string
  value: string
  options: { value: string; label: string; disabled?: boolean }[]
  error?: string
  onChange: (value: string) => void
  children?: ReactNode
}

function ChoiceField({ id, label, value, options, error, onChange, children }: ChoiceFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {children}
      {error ? <FieldError errors={[error]} /> : null}
    </Field>
  )
}

type AssistantModelFieldsProps = {
  value: AssistantChoice
  providersReady: readonly AssistantProvider[]
  errors: Record<string, string>
  onChange: (choice: AssistantChoice) => void
}

export function AssistantModelFields({ value: { provider, model, reasoning }, providersReady, errors, onChange }: AssistantModelFieldsProps) {
  const withoutKey = ASSISTANT_PROVIDERS.filter((name) => !providersReady.includes(name))

  return (
    <>
      <ChoiceField
        id="settings-assistant-provider"
        label="IA"
        value={provider}
        options={ASSISTANT_PROVIDERS.map((name) => ({ value: name, label: ASSISTANT_PROVIDER_NAMES[name], disabled: withoutKey.includes(name) }))}
        error={errors.provider}
        onChange={(next) => onChange(assistantChoiceFrom({ provider: next }))}
      >
        {withoutKey.length > 0 ? <FieldDescription>Falta la clave en el servidor: {withoutKey.map((name) => ASSISTANT_PROVIDER_NAMES[name]).join(" y ")}</FieldDescription> : null}
      </ChoiceField>
      <ChoiceField
        id="settings-assistant-model"
        label="Modelo"
        value={model}
        options={ASSISTANT_MODELS[provider].map(({ id, name }) => ({ value: id, label: name }))}
        error={errors.model}
        onChange={(next) => onChange(assistantChoiceFrom({ provider, model: next, reasoning }))}
      >
        {provider === "deepseek" && model !== DEEPSEEK_READER ? <FieldDescription>Los documentos se procesan siempre con {assistantModelFrom(provider, DEEPSEEK_READER).name}</FieldDescription> : null}
      </ChoiceField>
      <ChoiceField
        id="settings-assistant-reasoning"
        label="Razonamiento"
        value={reasoning}
        options={assistantModelFrom(provider, model).reasoning.map((level) => ({ value: level, label: ASSISTANT_REASONING_NAMES[level] }))}
        error={errors.reasoning}
        onChange={(next) => onChange(assistantChoiceFrom({ provider, model, reasoning: next }))}
      >
        <FieldDescription>Un nivel mayor aumenta el tiempo y el costo</FieldDescription>
      </ChoiceField>
    </>
  )
}
