"use client"

import { LocateFixed, Pencil, Plus, Trash2 } from "lucide-react"
import { useId, useState, type FormEvent } from "react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { dataKey, isDataKey, type PresetDraft } from "@/lib/templateData"

export type PresetSourceField = { key: string; label: string }

type TemplatePresetsEditorProps = {
  presets: PresetDraft[]
  fields: PresetSourceField[]
  disabled: boolean
  onChange: (next: PresetDraft[]) => void
  onGoTo: (field: string) => void
}

type Editing = { key: string | null }
const ORDER = ["clave", "etiqueta", "campo"] as const

const formSchema = (taken: string[], fields: string[], creating: boolean) =>
  z.object({
    clave: z
      .string()
      .optional()
      .refine((value) => !creating || !value || isDataKey(value), "Use minúsculas, números y _, y empiece con una letra")
      .refine((value) => !creating || !value || !taken.includes(value), "Ya hay un contenido con esa clave"),
    etiqueta: z.string().trim().min(1, "Escriba el nombre del contenido").max(120, "Use hasta 120 caracteres"),
    campo: z.string().refine((value) => fields.includes(value), "Elija el campo de donde sale el contenido"),
  })

function PresetForm({ presets, fields, editing, onDone }: { presets: PresetDraft[]; fields: PresetSourceField[]; editing: Editing; onDone: (preset: PresetDraft) => void }) {
  const id = useId()
  const original = presets.find((preset) => preset.key === editing.key)
  const creating = editing.key === null
  const form = useSchemaForm(formSchema(presets.map((preset) => preset.key), fields.map((field) => field.key), creating), {
    defaultValues: { clave: "", etiqueta: original?.label ?? "", campo: original?.field ?? "" },
  })
  const errors = Object.fromEntries(ORDER.map((name) => [name, errorMessages(form.formState.errors[name]) ?? []]))
  const focusFirst = (): void => {
    const first = ORDER.find((name) => form.getFieldState(name).invalid)
    document.getElementById(`${id}-${first}`)?.focus()
  }
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    void form.handleSubmit(
      (valid) => {
        const values = form.getValues()
        const key = creating ? valid.clave || dataKey(valid.etiqueta, presets.map((preset) => preset.key)) : editing.key!
        onDone({ key, label: values.etiqueta ?? valid.etiqueta, field: valid.campo })
      },
      () => setTimeout(focusFirst, 0),
    )(event)
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        {creating ? (
          <Field data-path="clave" data-invalid={errors.clave!.length > 0}>
            <FieldLabel htmlFor={`${id}-clave`}>Clave</FieldLabel>
            <Input id={`${id}-clave`} {...form.register("clave")} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={errors.clave!.length > 0} aria-describedby={`${id}-clave-ayuda`} />
            <FieldDescription id={`${id}-clave-ayuda`}>Opcional. Si la deja vacía, se arma con el nombre. No se puede cambiar después</FieldDescription>
            <FieldError errors={errors.clave} />
          </Field>
        ) : null}
        <Field data-path="etiqueta" data-invalid={errors.etiqueta!.length > 0}>
          <FieldLabel htmlFor={`${id}-etiqueta`}>Nombre</FieldLabel>
          <Input id={`${id}-etiqueta`} {...form.register("etiqueta")} autoComplete="off" aria-invalid={errors.etiqueta!.length > 0} />
          <FieldError errors={errors.etiqueta} />
        </Field>
        <Field data-path="campo" data-invalid={errors.campo!.length > 0}>
          <FieldLabel htmlFor={`${id}-campo`}>Campo de donde sale</FieldLabel>
          <NativeSelect id={`${id}-campo`} {...form.register("campo")} aria-invalid={errors.campo!.length > 0} aria-describedby={`${id}-campo-ayuda`}>
            <NativeSelectOption value="" disabled>
              Elija un campo
            </NativeSelectOption>
            {fields.map((field) => (
              <NativeSelectOption key={field.key} value={field.key}>
                {field.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription id={`${id}-campo-ayuda`}>El contenido es el de ese campo. Para cambiarlo, edite el campo en la hoja</FieldDescription>
          <FieldError errors={errors.campo} />
        </Field>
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

export function TemplatePresetsEditor({ presets, fields, disabled, onChange, onGoTo }: TemplatePresetsEditorProps) {
  const headingId = useId()
  const [editing, setEditing] = useState<Editing | null>(null)
  const fieldName = (key: string): string => fields.find((field) => field.key === key)?.label ?? key

  const done = (preset: PresetDraft): void => {
    setEditing(null)
    onChange(presets.some((item) => item.key === preset.key) ? presets.map((item) => (item.key === preset.key ? preset : item)) : [...presets, preset])
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id={headingId} className="text-base font-semibold">Contenidos predefinidos</h3>
          <p className="text-base text-muted-foreground">Copian el contenido de un campo. Se ponen en otro con «Contenido predefinido»</p>
        </div>
        <Button type="button" variant="outline" size="sm" data-preset-new disabled={disabled} onClick={() => setEditing({ key: null })}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nuevo contenido
        </Button>
      </div>
      <ul aria-label="Contenidos predefinidos" className="flex flex-col divide-y rounded-md border">
        {presets.map((preset) => (
          <li key={preset.key} data-preset={preset.key} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-base font-medium">{preset.label}</p>
              <p className="text-base text-muted-foreground">
                <code>{preset.key}</code> · Campo «{fieldName(preset.field)}»
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" aria-label={`Ir al campo de «${preset.label}»`} onClick={() => onGoTo(preset.field)}>
              <LocateFixed data-icon="inline-start" aria-hidden="true" />
              Ir al campo
            </Button>
            <Button type="button" variant="ghost" size="sm" aria-label={`Editar «${preset.label}»`} disabled={disabled} onClick={() => setEditing({ key: preset.key })}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Editar
            </Button>
            <Button type="button" variant="ghost" size="sm" aria-label={`Borrar «${preset.label}»`} disabled={disabled} onClick={() => onChange(presets.filter((item) => item.key !== preset.key))}>
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Borrar
            </Button>
          </li>
        ))}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.key ? "Editar contenido predefinido" : "Nuevo contenido predefinido"}</DialogTitle>
            <DialogDescription>Se aplica al guardar la plantilla</DialogDescription>
          </DialogHeader>
          {editing ? <PresetForm key={editing.key ?? ""} presets={presets} fields={fields} editing={editing} onDone={done} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  )
}
