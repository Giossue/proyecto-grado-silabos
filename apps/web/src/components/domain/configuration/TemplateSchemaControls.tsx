"use client"

import { Braces, Plus, Trash2 } from "lucide-react"
import { useId, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { useFieldControl } from "@/components/ui/field-context"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { isObject, type JsonSchema } from "@/lib/templateCode"
import {
  dataTypes,
  fieldProperties,
  newField,
  newOption,
  retyped,
  ruleLabel,
  shownProperties,
  withProperty,
  type ChoiceValue,
  type JsonObject,
  type SchemaProperty,
} from "@/lib/templateSchema"

export type SchemaControlsContext = {
  root: JsonSchema
  disabled: boolean
  errors: Record<string, string[]>
  onCode: () => void
}

type Change = (value: unknown) => void
type ControlProps = { context: SchemaControlsContext; property: SchemaProperty; value: unknown; path: string; onChange: Change }

const NESTED = "flex flex-col gap-3 border-l-2 border-border pl-3"
const DEFAULT_CHOICE = ""

function Aria({ describedBy, children }: { describedBy?: string; children: (aria: { "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const control = useFieldControl(describedBy)
  return children({ ...(describedBy ? { "aria-describedby": describedBy } : {}), ...control })
}

function Help({ id, text }: { id: string; text: string }) {
  return text ? <FieldDescription id={id}>{text}</FieldDescription> : null
}

function ScalarControl({ context, property, value, path, onChange }: ControlProps) {
  const id = useId()
  const help = `${id}-ayuda`
  const errors = context.errors[path] ?? []
  const { control } = property
  const describedBy = property.description ? help : undefined

  if (control.kind === "boolean") {
    return (
      <Field orientation="horizontal" data-path={path} data-invalid={errors.length > 0}>
        <Aria describedBy={describedBy}>
          {(aria) => <Switch id={id} checked={value === true} disabled={context.disabled} onCheckedChange={(checked) => onChange(checked ? true : undefined)} {...aria} />}
        </Aria>
        <FieldContent>
          <FieldLabel htmlFor={id}>{property.label}</FieldLabel>
          <Help id={help} text={property.description} />
          <FieldError errors={errors} />
        </FieldContent>
      </Field>
    )
  }

  const input = (() => {
    if (control.kind === "choice") {
      const index = control.values.findIndex((item) => item === value)
      return (
        <Aria describedBy={describedBy}>
          {(aria) => (
            <NativeSelect id={id} value={index < 0 ? DEFAULT_CHOICE : String(index)} disabled={context.disabled} onChange={(event) => onChange(event.target.value === DEFAULT_CHOICE ? undefined : control.values[Number(event.target.value)])} {...aria}>
              {property.required ? (index < 0 ? <NativeSelectOption value={DEFAULT_CHOICE} disabled>Elija una opción</NativeSelectOption> : null) : <NativeSelectOption value={DEFAULT_CHOICE}>Por defecto</NativeSelectOption>}
              {control.values.map((item: ChoiceValue, position) => <NativeSelectOption key={String(item)} value={String(position)} data-value={String(item)}>{control.labels?.[position] ?? String(item)}</NativeSelectOption>)}
            </NativeSelect>
          )}
        </Aria>
      )
    }
    if (control.kind === "number") {
      return (
        <Input
          id={id}
          type="number"
          inputMode={control.integer ? "numeric" : "decimal"}
          step={control.integer ? 1 : "any"}
          value={typeof value === "number" || typeof value === "string" ? String(value) : ""}
          disabled={context.disabled}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value === "" ? undefined : Number(event.target.value))}
        />
      )
    }
    return (
      <Input
        id={id}
        value={typeof value === "string" ? value : ""}
        disabled={context.disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value === "" && !property.required ? undefined : event.target.value)}
      />
    )
  })()

  return (
    <Field data-path={path} data-invalid={errors.length > 0}>
      <FieldLabel htmlFor={id}>{property.label}</FieldLabel>
      {input}
      <Help id={help} text={property.description} />
      <FieldError errors={errors} />
    </Field>
  )
}

function CodeControl({ context, property, path }: Omit<ControlProps, "value" | "onChange">) {
  const errors = context.errors[path] ?? []
  return (
    <Field data-path={path} data-invalid={errors.length > 0}>
      <FieldContent>
        <span className="text-base font-medium">{property.label}</span>
        <Help id={`${path}-ayuda`} text={property.description} />
      </FieldContent>
      <Aria>
        {(aria) => (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={context.onCode} {...aria}>
            <Braces data-icon="inline-start" aria-hidden="true" />
            Editar en Código
          </Button>
        )}
      </Aria>
      <FieldError errors={errors} />
    </Field>
  )
}

function OptionsControl({ context, property, value, path, onChange }: ControlProps) {
  const options = isObject(value) ? Object.entries(value) : []
  const errors = context.errors[path] ?? []
  const rename = (key: string, label: string): void => onChange(withProperty(isObject(value) ? value : {}, key, label))
  const remove = (key: string): void => onChange(withProperty(isObject(value) ? value : {}, key, undefined))
  const add = (): void => {
    const [key, label] = newOption(options.map(([name]) => name))
    onChange({ ...(isObject(value) ? value : {}), [key]: label })
  }
  return (
    <FieldSet data-path={path} className="gap-3">
      <FieldLegend variant="label" className="mb-0">{property.label}</FieldLegend>
      {property.description ? <FieldDescription>{property.description}</FieldDescription> : null}
      <div className={NESTED}>
        {options.map(([key, label], index) => (
          <OptionRow key={key} context={context} name={key} label={typeof label === "string" ? label : ""} path={`${path}.${index}`} onRename={(text) => rename(key, text)} onRemove={() => remove(key)} />
        ))}
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={context.disabled} data-option-add onClick={add}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar opción
        </Button>
      </div>
      {errors.length ? <FieldError errors={errors} /> : null}
    </FieldSet>
  )
}

function OptionRow({ context, name, label, path, onRename, onRemove }: { context: SchemaControlsContext; name: string; label: string; path: string; onRename: (label: string) => void; onRemove: () => void }) {
  const id = useId()
  const errors = context.errors[path] ?? []
  return (
    <Field data-path={path} data-invalid={errors.length > 0}>
      <FieldLabel htmlFor={id}>Opción «{name}»</FieldLabel>
      <div className="flex items-center gap-2">
        <Input id={id} value={label} disabled={context.disabled} onChange={(event) => onRename(event.target.value)} />
        <Button type="button" variant="ghost" size="sm" disabled={context.disabled} data-option-remove onClick={onRemove}>
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Quitar
        </Button>
      </div>
      <FieldError errors={errors} />
    </Field>
  )
}

function RulesControl({ context, property, value, path, onChange }: ControlProps) {
  const rules = Array.isArray(value) ? value : []
  const names = rules.filter((rule): rule is string => typeof rule === "string")
  const catalog = property.control.kind === "rules" ? property.control.catalog : []
  const shown = [...catalog, ...names.filter((name) => !catalog.includes(name))]
  const own = rules.filter((rule) => typeof rule !== "string").length
  const errorsOf = (match: (rule: unknown) => boolean): string[] => rules.flatMap((rule, index) => (match(rule) ? context.errors[`${path}.${index}`] ?? [] : []))
  const toggle = (name: string, checked: boolean): void => {
    const next = checked ? [...rules, name] : rules.filter((rule) => rule !== name)
    onChange(next.length ? next : undefined)
  }
  const ownErrors = [...(context.errors[path] ?? []), ...errorsOf((rule) => typeof rule !== "string")]
  return (
    <FieldSet data-path={path} className="gap-3">
      <FieldLegend variant="label" className="mb-0">{property.label}</FieldLegend>
      {property.description ? <FieldDescription>Se revisan al guardar o al enviar el sílabo</FieldDescription> : null}
      <div className="flex flex-col gap-2">
        {shown.map((name) => (
          <RuleRow key={name} context={context} name={name} path={`${path}.${name}`} checked={names.includes(name)} errors={errorsOf((rule) => rule === name)} onToggle={(checked) => toggle(name, checked)} />
        ))}
      </div>
      {own ? (
        <Field data-path={`${path}.propias`} data-invalid={ownErrors.length > 0}>
          <span className="text-base">{own === 1 ? "1 regla propia se edita en «Código»" : `${own} reglas propias se editan en «Código»`}</span>
          <Aria>
            {(aria) => (
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={context.onCode} {...aria}>
                <Braces data-icon="inline-start" aria-hidden="true" />
                Editar en Código
              </Button>
            )}
          </Aria>
          <FieldError errors={ownErrors} />
        </Field>
      ) : ownErrors.length ? <FieldError errors={ownErrors} /> : null}
    </FieldSet>
  )
}

function RuleRow({ context, name, path, checked, errors, onToggle }: { context: SchemaControlsContext; name: string; path: string; checked: boolean; errors: string[]; onToggle: (checked: boolean) => void }) {
  const id = useId()
  return (
    <Field orientation="horizontal" data-path={path} data-invalid={errors.length > 0}>
      <Aria>
        {(aria) => <Checkbox id={id} checked={checked} disabled={context.disabled} onCheckedChange={(state) => onToggle(state === true)} {...aria} />}
      </Aria>
      <FieldContent>
        <FieldLabel htmlFor={id}>{ruleLabel(name)}</FieldLabel>
        <FieldDescription>{name}</FieldDescription>
        <FieldError errors={errors} />
      </FieldContent>
    </Field>
  )
}

function FieldsControl({ context, property, value, path, onChange }: ControlProps) {
  const fields = isObject(value) ? Object.entries(value) : []
  const errors = context.errors[path] ?? []
  const current = isObject(value) ? value : {}
  const add = (): void => {
    const [key, field] = newField(fields.map(([name]) => name))
    onChange({ ...current, [key]: field })
  }
  return (
    <FieldSet data-path={path} className="gap-3">
      <FieldLegend variant="label" className="mb-0">{property.label}</FieldLegend>
      {property.description ? <FieldDescription>{property.description}</FieldDescription> : null}
      <div className={NESTED}>
        {fields.map(([key, field]) => (
          <DataField key={key} context={context} name={key} field={field} path={`${path}.${key}`} onChange={(next) => onChange(withProperty(current, key, next))} />
        ))}
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={context.disabled} data-field-add onClick={add}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar dato
        </Button>
      </div>
      {errors.length ? <FieldError errors={errors} /> : null}
    </FieldSet>
  )
}

function DataField({ context, name, field, path, onChange }: { context: SchemaControlsContext; name: string; field: unknown; path: string; onChange: (value: unknown) => void }) {
  const typeId = useId()
  const properties = fieldProperties(context.root, field)
  const errors = context.errors[path] ?? []
  const typeErrors = context.errors[`${path}.tipo`] ?? []
  const value: JsonObject = isObject(field) ? field : {}
  const title = typeof value.titulo === "string" && value.titulo.trim() ? value.titulo : name
  const types = dataTypes(context.root)
  return (
    <FieldSet data-path={path} className="gap-3 rounded-lg border p-3">
      <FieldLegend variant="label" className="mb-0 px-1">{title}</FieldLegend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-base text-muted-foreground">Clave: <code className="font-mono">{name}</code></span>
        <Button type="button" variant="ghost" size="sm" disabled={context.disabled} data-field-remove onClick={() => onChange(undefined)}>
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Quitar dato
        </Button>
      </div>
      {errors.length ? <FieldError errors={errors} /> : null}
      {properties ? (
        <>
          <Field data-path={`${path}.tipo`} data-invalid={typeErrors.length > 0}>
            <FieldLabel htmlFor={typeId}>Tipo</FieldLabel>
            <Aria>
              {(aria) => (
                <NativeSelect id={typeId} value={String(value.tipo)} disabled={context.disabled} onChange={(event) => onChange(retyped(context.root, field, event.target.value))} {...aria}>
                  {types.map((type) => <NativeSelectOption key={type.value} value={type.value}>{type.label}</NativeSelectOption>)}
                </NativeSelect>
              )}
            </Aria>
            <FieldError errors={typeErrors} />
          </Field>
          <SchemaProperties context={context} properties={properties} value={value} path={path} onChange={onChange} />
        </>
      ) : (
        <CodeControl context={context} property={{ name, label: "Forma propia", description: "Este dato tiene una forma que se edita en «Código»", control: { kind: "code" }, required: false }} path={`${path}.forma`} />
      )}
    </FieldSet>
  )
}

export function SchemaProperties({ context, properties, value, path, onChange }: { context: SchemaControlsContext; properties: SchemaProperty[]; value: JsonObject; path: string; onChange: (value: JsonObject) => void }) {
  const at = (name: string): string => (path ? `${path}.${name}` : name)
  return shownProperties(properties, value).map((property) => {
    const props: ControlProps = { context, property, value: value[property.name], path: at(property.name), onChange: (next) => onChange(withProperty(value, property.name, next)) }
    switch (property.control.kind) {
      case "fields":
        return <FieldsControl key={property.name} {...props} />
      case "options":
        return <OptionsControl key={property.name} {...props} />
      case "rules":
        return <RulesControl key={property.name} {...props} />
      case "code":
        return <CodeControl key={property.name} context={context} property={property} path={props.path} />
      default:
        return <ScalarControl key={property.name} {...props} />
    }
  })
}
