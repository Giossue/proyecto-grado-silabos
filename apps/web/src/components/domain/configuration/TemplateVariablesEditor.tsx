"use client"

import { useQuery } from "@tanstack/react-query"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useId, useState, type FormEvent } from "react"
import { z } from "zod"
import { templateSchemaQuery } from "@/components/domain/configuration/TemplateBlockCode"
import { SchemaProperties } from "@/components/domain/configuration/TemplateSchemaControls"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import type { JsonSchema } from "@/lib/templateCode"
import { dataKey, isDataKey, sourceLabel, usedMessage, type VariableDraft, type VariableDrafts } from "@/lib/templateData"
import { variableProperties, type JsonObject } from "@/lib/templateSchema"

type TemplateVariablesEditorProps = {
  variables: VariableDrafts | null
  failed: boolean
  disabled: boolean
  usesOf: (key: string) => string[]
  onChange: (next: VariableDrafts) => void
}

type Editing = { key: string | null }
const NAMES = ["etiqueta", "fuente", "ejemplo", "formato", "igual_a"] as const
const ORDER = ["clave", ...NAMES] as const
type Values = { clave?: string; etiqueta?: string; fuente?: string; ejemplo?: string; formato?: string; igual_a?: string }

const formSchema = (taken: string[], sources: string[], creating: boolean) =>
  z.object({
    clave: z
      .string()
      .optional()
      .refine((value) => !creating || !value || isDataKey(value), "Use minúsculas, números y _, y empiece con una letra")
      .refine((value) => !creating || !value || !taken.includes(value), "Ya hay un dato con esa clave"),
    etiqueta: z.string({ error: "Escriba el nombre del dato" }).trim().min(1, "Escriba el nombre del dato").max(120, "Use hasta 120 caracteres"),
    fuente: z.string({ error: "Elija de dónde sale el dato" }).refine((value) => sources.includes(value), "Elija de dónde sale el dato"),
    ejemplo: z.string().max(500, "Use hasta 500 caracteres").optional(),
    formato: z.string().optional(),
    igual_a: z.string().max(500, "Use hasta 500 caracteres").optional(),
  })

function draftOf(values: Values, original: VariableDraft | undefined): VariableDraft {
  const keys = [...Object.keys(original ?? {}), ...NAMES].filter((name, index, all) => all.indexOf(name) === index)
  return Object.fromEntries(keys.flatMap((name) => {
    const value = values[name as (typeof NAMES)[number]]
    return typeof value === "string" && (value !== "" || name === "etiqueta") ? [[name, value]] : []
  })) as VariableDraft
}

function VariableForm({ root, variables, editing, onDone }: { root: JsonSchema; variables: VariableDrafts; editing: Editing; onDone: (key: string, draft: VariableDraft) => void }) {
  const id = useId()
  const original = editing.key ? variables[editing.key] : undefined
  const creating = editing.key === null
  const properties = variableProperties(root, sourceLabel)
  const sources = properties.find((property) => property.name === "fuente")?.control
  const allowed = sources?.kind === "choice" ? sources.values.map(String) : []
  const form = useSchemaForm(formSchema(Object.keys(variables), allowed, creating), { defaultValues: { ...(original ?? {}) } as Values })
  const values = form.watch()
  const errors = Object.fromEntries(ORDER.map((name) => [name, errorMessages(form.formState.errors[name]) ?? []]))
  const shown = Object.fromEntries(NAMES.flatMap((name) => (values[name] !== undefined ? [[name, values[name]]] : []))) as JsonObject

  const change = (next: JsonObject): void => {
    for (const name of NAMES) {
      if (next[name] === values[name]) continue
      form.setValue(name, typeof next[name] === "string" ? (next[name] as string) : undefined)
      form.clearErrors(name)
    }
  }
  const focusFirst = (): void => {
    const first = ORDER.find((name) => form.getFieldState(name).invalid)
    document.querySelector<HTMLElement>(`[data-variable-form="${id}"] [data-path="${first}"] :is(input, select)`)?.focus()
  }
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    void form.handleSubmit(
      (valid) => {
        const key = creating ? valid.clave || dataKey(valid.etiqueta, Object.keys(variables)) : editing.key!
        onDone(key, draftOf(values, original))
      },
      () => setTimeout(focusFirst, 0),
    )(event)
  }

  return (
    <form data-variable-form={id} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        {creating ? (
          <Field data-path="clave" data-invalid={errors.clave!.length > 0}>
            <FieldLabel htmlFor={`${id}-clave`}>Clave</FieldLabel>
            <Input id={`${id}-clave`} {...form.register("clave")} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={errors.clave!.length > 0} aria-describedby={`${id}-clave-ayuda`} />
            <FieldDescription id={`${id}-clave-ayuda`}>Opcional. Si la deja vacía, se arma con el nombre. No se puede cambiar después</FieldDescription>
            <FieldError errors={errors.clave} />
          </Field>
        ) : null}
        <SchemaProperties context={{ root, disabled: false, errors, onCode: () => undefined }} properties={properties} value={shown} path="" onChange={change} />
      </FieldGroup>
      <DialogFooter>
        <Button type="submit">
          <Pencil data-icon="inline-start" aria-hidden="true" />
          Aplicar
        </Button>
      </DialogFooter>
    </form>
  )
}

export function TemplateVariablesEditor({ variables, failed, disabled, usesOf, onChange }: TemplateVariablesEditorProps) {
  const headingId = useId()
  const schemaQuery = useQuery(templateSchemaQuery)
  const root = (schemaQuery.data as JsonSchema | undefined) ?? null
  const [editing, setEditing] = useState<Editing | null>(null)
  const [refused, setRefused] = useState<{ key: string; message: string } | null>(null)

  const remove = (key: string): void => {
    const places = usesOf(key)
    if (places.length) {
      setRefused({ key, message: usedMessage(places) })
      return
    }
    setRefused(null)
    onChange(Object.fromEntries(Object.entries(variables ?? {}).filter(([name]) => name !== key)))
  }
  const done = (key: string, draft: VariableDraft): void => {
    setEditing(null)
    onChange(Object.prototype.hasOwnProperty.call(variables ?? {}, key) ? Object.fromEntries(Object.entries(variables ?? {}).map(([name, item]) => [name, name === key ? draft : item])) : { ...variables, [key]: draft })
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id={headingId} className="text-base font-semibold">Datos del sistema</h3>
          <p className="text-base text-muted-foreground">Los pone el sistema en cada sílabo. En un texto se insertan con «Dato del sistema»</p>
        </div>
        <Button type="button" variant="outline" size="sm" data-variable-new disabled={disabled || !variables || !root} onClick={() => setEditing({ key: null })}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nuevo dato
        </Button>
      </div>
      {failed ? <p role="alert" className="text-base text-destructive-text">No se pudieron leer los datos de la plantilla</p> : null}
      {!variables && !failed ? <Spinner aria-label="Cargando datos" /> : null}
      {variables ? (
        <ul aria-label="Datos del sistema" className="flex flex-col divide-y rounded-md border">
          {Object.entries(variables).map(([key, variable]) => (
            <li key={key} data-variable={key} className="flex flex-col gap-1 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium">{variable.etiqueta}</p>
                  <p className="text-base text-muted-foreground">
                    <code>{key}</code> · {sourceLabel(variable.fuente)}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" aria-label={`Editar «${variable.etiqueta}»`} disabled={disabled || !root} onClick={() => setEditing({ key })}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Editar
                </Button>
                <Button type="button" variant="ghost" size="sm" aria-label={`Borrar «${variable.etiqueta}»`} disabled={disabled} onClick={() => remove(key)}>
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                  Borrar
                </Button>
              </div>
              {refused?.key === key ? <p role="alert" className="text-base text-destructive-text">{refused.message}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.key ? "Editar dato automático" : "Nuevo dato automático"}</DialogTitle>
            <DialogDescription>Elija de dónde lo toma el sistema. Se aplica al guardar la plantilla</DialogDescription>
          </DialogHeader>
          {editing && root && variables ? <VariableForm key={editing.key ?? ""} root={root} variables={variables} editing={editing} onDone={done} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  )
}
