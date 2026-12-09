"use client"

import { Braces, ListRestart, Plus, Trash2 } from "lucide-react"
import { useId, type ReactNode } from "react"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { useFieldControl } from "@/components/ui/field-context"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { isObject, type JsonSchema } from "@/lib/templateCode"
import {
  conditionFor,
  conditionKey,
  conditionTargets,
  conditionTest,
  conditionTests,
  dataTypes,
  fieldProperties,
  newField,
  newOption,
  otherTarget,
  readCondition,
  retyped,
  ruleLabel,
  shownProperties,
  withProperty,
  writtenCondition,
  type ChoiceValue,
  type ConditionTest,
  type DataType,
  type JsonObject,
  type SchemaProperty,
  type SimpleCondition,
} from "@/lib/templateSchema"

export type SchemaControlsContext = {
  root: JsonSchema
  disabled: boolean
  errors: Record<string, string[]>
  onCode: () => void
  props?: JsonObject
}

type Change = (value: unknown) => void
type ControlProps = { context: SchemaControlsContext; property: SchemaProperty; value: unknown; path: string; onChange: Change }
type Siblings = { fields: JsonObject; self: string }

const NESTED = "flex flex-col gap-3 border-l-2 border-border pl-3"
const DEFAULT_CHOICE = ""
const TYPE = "tipo"
const TEXT = "texto"
const LONG_TEXT = "texto largo"
const OPTIONS = "opciones"
const YES_NO = "sí/no"
const NUMBER = "número"
const HOURS = "horas"
const YES_NO_OPTIONS: JsonObject = { si: "Sí", no: "No" }
const NUMBER_FORMATS: DataType[] = [{ value: NUMBER, label: "Número" }, { value: HOURS, label: "Horas" }]
const CHOICES: SchemaProperty = { name: OPTIONS, label: "Opciones", description: "", control: { kind: "options" }, required: true }
const LIST = "lista"
const ALWAYS = ""
const NO_SIBLINGS: Siblings = { fields: {}, self: "" }
const TEST_LABELS: Record<ConditionTest, string> = { es: "es", vacio: "está vacío", lleno: "no está vacío", cero: "es cero", no_cero: "no es cero" }

type UnifiedType = { label: string; stored: string[]; description?: string }

const UNIFIED_TYPES: UnifiedType[] = [
  { label: "Texto", stored: [TEXT, LONG_TEXT] },
  { label: "Elegir una", stored: [OPTIONS, YES_NO] },
  { label: "Número", stored: [NUMBER, HOURS] },
  { label: "Grupo", stored: ["grupo"], description: "Reúne varios datos que van juntos" },
  { label: "Lista", stored: ["lista"], description: "Repite los mismos datos en varias filas" },
]

const unifiedOf = (stored: string): UnifiedType | null => UNIFIED_TYPES.find((type) => type.stored.includes(stored)) ?? null

const shownTypes = (stored: DataType[]): DataType[] => {
  const known = UNIFIED_TYPES.flatMap((type) => {
    const first = type.stored.find((value) => stored.some((item) => item.value === value))
    return first ? [{ value: first, label: type.label }] : []
  })
  return [...known, ...stored.filter((item) => !unifiedOf(item.value))]
}

const shownType = (types: DataType[], stored: string): string => {
  const unified = unifiedOf(stored)
  return types.find((type) => unified?.stored.includes(type.value))?.value ?? stored
}

const withChoices = (field: JsonObject, options: JsonObject): JsonObject =>
  JSON.stringify(options) === JSON.stringify(YES_NO_OPTIONS)
    ? withProperty(withProperty(field, TYPE, YES_NO), OPTIONS, undefined)
    : withProperty(withProperty(field, TYPE, OPTIONS), OPTIONS, options)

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

function OptionsControl({ context, property, value, path, onChange, actions = null }: ControlProps & { actions?: ReactNode }) {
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
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={context.disabled} data-option-add onClick={add}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Agregar opción
          </Button>
          {actions}
        </div>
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

function ConditionControl({ context, property, value, path, onChange, siblings }: ControlProps & { siblings: Siblings }) {
  const targetId = useId()
  const testId = useId()
  const valueId = useId()
  const errors = context.errors[path] ?? []
  const condition = readCondition(value)
  const offered = conditionTargets(siblings.fields, siblings.self, context.props)
  if (value !== undefined && !condition) return <CodeControl context={context} property={{ ...property, description: "" }} path={path} />
  if (!condition && !offered.length) return null
  const current = condition ? (offered.find((target) => target.key === conditionKey(condition)) ?? otherTarget(condition)) : null
  const targets = current && !offered.includes(current) ? [...offered, current] : offered
  const test = condition ? conditionTest(condition) : null
  const expected = condition && "equals" in condition ? condition.equals : undefined
  const write = (next: SimpleCondition | null): void => onChange(next ? writtenCondition(next) : undefined)
  const retarget = (key: string): void => {
    const target = targets.find((item) => item.key === key)
    if (!target) return write(null)
    const kept = test && conditionTests(target, null).includes(test) ? test : target.kind === "choice" ? "es" : "lleno"
    write(conditionFor(target, kept, expected))
  }
  return (
    <FieldSet data-path={path} data-invalid={errors.length > 0} className="gap-3">
      <FieldLegend variant="label" className="mb-0">{property.label}</FieldLegend>
      <div className={NESTED}>
        <Field>
          <FieldLabel htmlFor={targetId}>Dato</FieldLabel>
          <Aria>
            {(aria) => (
              <NativeSelect id={targetId} value={current?.key ?? ALWAYS} disabled={context.disabled} data-condition-target onChange={(event) => retarget(event.target.value)} {...aria}>
                <NativeSelectOption value={ALWAYS}>Siempre</NativeSelectOption>
                {targets.map((target) => <NativeSelectOption key={target.key} value={target.key}>{target.label}</NativeSelectOption>)}
              </NativeSelect>
            )}
          </Aria>
        </Field>
        {current && test ? (
          <Field>
            <FieldLabel htmlFor={testId}>Condición</FieldLabel>
            <NativeSelect id={testId} value={test} disabled={context.disabled} data-condition-test onChange={(event) => write(conditionFor(current, event.target.value as ConditionTest, expected))}>
              {conditionTests(current, test).map((item) => <NativeSelectOption key={item} value={item}>{TEST_LABELS[item]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        ) : null}
        {current && test === "es" ? (
          <Field>
            {current.kind === "choice" ? (
              <>
                <FieldLabel>Valor</FieldLabel>
                <ChoiceGroup label="Valor" value={typeof expected === "string" ? expected : ""} options={current.options} disabled={context.disabled} onValueChange={(next) => write(conditionFor(current, "es", next))} />
              </>
            ) : (
              <>
                <FieldLabel htmlFor={valueId}>Valor</FieldLabel>
                <Input id={valueId} value={typeof expected === "string" || typeof expected === "number" ? String(expected) : ""} disabled={context.disabled} data-condition-value onChange={(event) => write(conditionFor(current, "es", event.target.value))} />
              </>
            )}
          </Field>
        ) : null}
      </div>
      <FieldError errors={errors} />
    </FieldSet>
  )
}

function ElementControl({ context, property, value, path, onChange }: ControlProps) {
  return <DataField context={context} name={property.label} field={value} path={path} onChange={onChange} lone help={property.description} />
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
          <DataField key={key} context={context} name={key} field={field} path={`${path}.${key}`} siblings={current} onChange={(next) => onChange(withProperty(current, key, next))} />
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

type DataFieldProps = { context: SchemaControlsContext; name: string; field: unknown; path: string; siblings?: JsonObject; lone?: boolean; help?: string; onChange: (value: unknown) => void }

function DataField({ context, name, field, path, siblings = {}, lone = false, help = "", onChange }: DataFieldProps) {
  const typeId = useId()
  const linesId = useId()
  const formatId = useId()
  const properties = fieldProperties(context.root, field)
  const errors = context.errors[path] ?? []
  const typeErrors = context.errors[`${path}.${TYPE}`] ?? []
  const value: JsonObject = isObject(field) ? field : {}
  const title = typeof value.titulo === "string" && value.titulo.trim() ? value.titulo : name
  const stored = String(value[TYPE])
  const types = shownTypes(dataTypes(context.root)).filter((type) => !lone || stored === LIST || type.value !== LIST)
  const description = unifiedOf(stored)?.description
  const choice = stored === OPTIONS || stored === YES_NO
  const retype = (type: string): void => onChange(withProperty(value, TYPE, type))
  const choose = (options: unknown): void => onChange(withChoices(value, isObject(options) ? options : {}))
  const rest = choice ? (properties ?? []).filter((property) => property.name !== OPTIONS) : properties
  return (
    <FieldSet data-path={path} className="gap-3 rounded-lg border p-3">
      <FieldLegend variant="label" className="mb-0 px-1">{title}</FieldLegend>
      {lone ? (
        help ? <FieldDescription>{help}</FieldDescription> : null
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base text-muted-foreground">Clave: <code className="font-mono">{name}</code></span>
          <Button type="button" variant="ghost" size="sm" disabled={context.disabled} data-field-remove onClick={() => onChange(undefined)}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Quitar dato
          </Button>
        </div>
      )}
      {errors.length ? <FieldError errors={errors} /> : null}
      {properties ? (
        <>
          <Field data-path={`${path}.${TYPE}`} data-invalid={typeErrors.length > 0}>
            <FieldLabel htmlFor={typeId}>Tipo</FieldLabel>
            <Aria>
              {(aria) => (
                <NativeSelect id={typeId} value={shownType(types, stored)} disabled={context.disabled} onChange={(event) => onChange(retyped(context.root, field, event.target.value))} {...aria}>
                  {types.map((type) => <NativeSelectOption key={type.value} value={type.value}>{type.label}</NativeSelectOption>)}
                </NativeSelect>
              )}
            </Aria>
            {description ? <FieldDescription data-type-description>{description}</FieldDescription> : null}
            <FieldError errors={typeErrors} />
          </Field>
          {stored === TEXT || stored === LONG_TEXT ? (
            <Field orientation="horizontal">
              <Switch id={linesId} checked={stored === LONG_TEXT} disabled={context.disabled} data-text-lines onCheckedChange={(checked) => retype(checked ? LONG_TEXT : TEXT)} />
              <FieldLabel htmlFor={linesId}>Varias líneas</FieldLabel>
            </Field>
          ) : null}
          {stored === NUMBER || stored === HOURS ? (
            <Field>
              <FieldLabel htmlFor={formatId}>Formato</FieldLabel>
              <NativeSelect id={formatId} value={stored} disabled={context.disabled} data-number-format onChange={(event) => retype(event.target.value)}>
                {NUMBER_FORMATS.map((format) => <NativeSelectOption key={format.value} value={format.value}>{format.label}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          ) : null}
          {choice ? (
            <OptionsControl
              context={context}
              property={properties?.find((property) => property.name === OPTIONS) ?? CHOICES}
              value={stored === YES_NO ? YES_NO_OPTIONS : value[OPTIONS]}
              path={`${path}.${OPTIONS}`}
              onChange={choose}
              actions={
                <Button type="button" variant="outline" size="sm" disabled={context.disabled} data-yes-no onClick={() => choose(YES_NO_OPTIONS)}>
                  <ListRestart data-icon="inline-start" aria-hidden="true" />
                  Sí / No
                </Button>
              }
            />
          ) : null}
          <SchemaProperties context={context} properties={rest ?? []} value={value} path={path} siblings={{ fields: siblings, self: name }} onChange={onChange} />
        </>
      ) : (
        <CodeControl context={context} property={{ name, label: "Forma propia", description: "Este dato tiene una forma que se edita en «Código»", control: { kind: "code" }, required: false }} path={`${path}.forma`} />
      )}
    </FieldSet>
  )
}

type SchemaPropertiesProps = { context: SchemaControlsContext; properties: SchemaProperty[]; value: JsonObject; path: string; siblings?: Siblings; onChange: (value: JsonObject) => void }

export function SchemaProperties({ context, properties, value, path, siblings = NO_SIBLINGS, onChange }: SchemaPropertiesProps) {
  const at = (name: string): string => (path ? `${path}.${name}` : name)
  return shownProperties(properties, value).map((property) => {
    const props: ControlProps = { context, property, value: value[property.name], path: at(property.name), onChange: (next) => onChange(withProperty(value, property.name, next)) }
    switch (property.control.kind) {
      case "fields":
        return <FieldsControl key={property.name} {...props} />
      case "field":
        return <ElementControl key={property.name} {...props} />
      case "condition":
        return <ConditionControl key={property.name} {...props} siblings={siblings} />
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
