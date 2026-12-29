"use client"

import { Check, Trash2 } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Controller } from "react-hook-form"
import { removeManagedUserRole, updateManagedUser, type ManagedUser } from "@/api/admin-users"
import { ApiError } from "@/api/client"
import { EmailInput } from "@/components/domain/EmailInput"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { CoordinatorReplacementConfirm } from "@/components/domain/identity/CoordinatorReplacementConfirm"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { applyApiErrors, errorMessages, generalMessage, useSchemaForm } from "@/lib/forms"
import { joinName, NAME_PARTS, splitName } from "@/lib/personName"
import { roleNeedsCareer } from "@/lib/roles"
import { managedUserEditFormSchema, type ManagedUserEditFormValues } from "@silabos/shared/schemas/people"

type ManagedUserEditFormProps = {
  user: ManagedUser
  roles: { codigo: string; nombre: string }[]
  careers: { id: string; nombre: string }[]
  onSaved: (message: string) => void
  onCancel: () => void
  /** La cuenta de quien edita: no puede quitarse su rol de Administrador. */
  own?: boolean
  secondary?: ReactNode
}

type Role = ManagedUser["roles"][number]

const SHOWN_FIELDS = [...NAME_PARTS.map((part) => part.key), "nombre", "cedula", "correo_electronico", "role_code", "career_id"]

const formFor = (user: ManagedUser): ManagedUserEditFormValues => ({ ...splitName(user.nombre), correo_electronico: user.correo_electronico, cedula: user.cedula ?? "", role_code: "", career_id: "" })

export function ManagedUserEditForm({ user, roles, careers, onSaved, onCancel, own = false, secondary }: ManagedUserEditFormProps) {
  const [processing, setProcessing] = useState(false)
  const savedName = joinName(splitName(user.nombre))
  const form = useSchemaForm(
    (values: ManagedUserEditFormValues) => managedUserEditFormSchema({ checkNames: joinName(values) !== savedName, roleCode: values.role_code }),
    { defaultValues: formFor(user) },
  )
  const { errors } = form.formState
  const failure = generalMessage(errors, SHOWN_FIELDS)
  const [formUser, setFormUser] = useState(user.id)
  if (formUser !== user.id) {
    setFormUser(user.id)
    form.reset(formFor(user))
  }
  const [removing, setRemoving] = useState<Role | null>(null)
  const shownRemoving = useShownWhileClosing(removing)
  const [removeProcessing, setRemoveProcessing] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [replacement, setReplacement] = useState<string | null>(null)

  const assignableRoles = roles.filter((role) => roleNeedsCareer(role.codigo) || !user.roles.some((current) => current.code === role.codigo))
  const values = form.watch()
  const unchanged = joinName(values) === savedName && values.correo_electronico === user.correo_electronico && (values.cedula ?? "").trim() === (user.cedula ?? "") && !values.role_code
  const nameMessages = [...(errorMessages(errors.nombres) ?? []), ...(errorMessages(errors.apellidos) ?? []), ...(errorMessages((errors as Record<string, never>).nombre) ?? [])]

  const removeRole = async (): Promise<void> => {
    if (!removing) return
    setRemoveProcessing(true)
    setRemoveError(null)
    try {
      const result = await removeManagedUserRole(user.id, removing.id)
      setRemoving(null)
      onSaved(result.message)
    } catch (reason) {
      setRemoveError(reason instanceof ApiError ? (Object.values(reason.errors).flat()[0] ?? reason.message) : "No se pudo quitar el rol")
    } finally {
      setRemoveProcessing(false)
    }
  }

  const send = async (current: ManagedUserEditFormValues, replaceCoordinator = false): Promise<void> => {
    setProcessing(true)
    const payload: { nombre: string; correo_electronico: string; cedula: string; role_code?: string; career_id?: string | null; replace_coordinator?: boolean } = {
      nombre: joinName(current),
      correo_electronico: current.correo_electronico,
      cedula: (current.cedula ?? "").trim(),
    }
    if (current.role_code) {
      payload.role_code = current.role_code
      payload.career_id = roleNeedsCareer(current.role_code) ? (current.career_id ?? "") : null
    }
    if (replaceCoordinator) payload.replace_coordinator = true
    try {
      const result = await updateManagedUser(user.id, payload)
      setReplacement(null)
      onSaved(result.message)
    } catch (reason) {
      const message = reason instanceof ApiError ? (reason.errors.replace_coordinator?.[0] ?? null) : null
      setReplacement(message)
      if (message === null) applyApiErrors(form.setError, reason, { fallback: "No se pudo guardar la cuenta. Inténtelo de nuevo" })
    } finally {
      setProcessing(false)
    }
  }

  return (
    <>
      <form onSubmit={form.handleSubmit((current) => send(current))}>
        <FieldGroup>
          {failure ? <FeedbackAlert message={failure} /> : null}
          <div className="grid grid-cols-2 items-start gap-4">
            {NAME_PARTS.map((part) => (
              <Controller
                key={part.key}
                name={part.key}
                control={form.control}
                render={({ field }) => (
                  <Field data-invalid={nameMessages.length > 0}>
                    <FieldLabel htmlFor={`managed-edit-${part.key}-${user.id}`} required>
                      {part.label}
                    </FieldLabel>
                    <Input
                      {...field}
                      id={`managed-edit-${part.key}-${user.id}`}
                      lang="es"
                      autoCapitalize="characters"
                      placeholder={part.placeholder}
                      aria-required="true"
                      onChange={(event) => field.onChange(event.target.value)}
                    />
                  </Field>
                )}
              />
            ))}
          </div>
          <FieldError errors={nameMessages.length > 0 ? nameMessages : undefined} />
          <Controller
            name="cedula"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`managed-edit-cedula-${user.id}`} required>
                  Cédula
                </FieldLabel>
                <Input {...field} value={field.value ?? ""} id={`managed-edit-cedula-${user.id}`} inputMode="numeric" maxLength={10} autoComplete="off" placeholder="10 dígitos" aria-required="true" />
                <FieldError errors={errorMessages(fieldState.error)} />
              </Field>
            )}
          />
          <Controller
            name="correo_electronico"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`managed-edit-email-${user.id}`} required>
                  Correo institucional
                </FieldLabel>
                <EmailInput {...field} id={`managed-edit-email-${user.id}`} aria-required="true" disabled={!user.pending_activation} />
                <FieldError errors={errorMessages(fieldState.error)} />
              </Field>
            )}
          />
          {user.roles.length > 1 ? (
            <Field>
              <FieldLabel>Roles vigentes</FieldLabel>
              <ul className="divide-y rounded-md border text-sm">
                {user.roles.map((role) => (
                  <li key={role.id} className="flex min-h-12 items-center gap-4 px-3 py-2">
                    <span className="shrink-0 font-semibold">{role.name}</span>
                    <span className="ml-auto min-w-0 text-right wrap-break-word text-muted-foreground">{role.career_name ?? "Todas las carreras"}</span>
                    {own && role.code === "administrador" ? null : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Quitar el rol ${role.name}${role.career_name ? ` de ${role.career_name}` : ""}`}
                        onClick={() => {
                          setRemoving(role)
                          setRemoveError(null)
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        Quitar
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Field>
          ) : null}
          {assignableRoles.length > 0 ? (
            <Field data-invalid={Boolean(errors.role_code)}>
              <FieldLabel htmlFor={`managed-edit-role-${user.id}`}>{user.roles.length > 0 ? "Agregar otro rol (opcional)" : "Agregar rol (opcional)"}</FieldLabel>
              <Select value={values.role_code} onValueChange={(value) => form.setValue("role_code", value)}>
                <SelectTrigger id={`managed-edit-role-${user.id}`}>
                  <SelectValue placeholder={user.roles.length > 0 ? "No agregar otro rol" : "No agregar un rol"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {assignableRoles.map((role) => (
                      <SelectItem key={role.codigo} value={role.codigo}>
                        {role.nombre}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError errors={errorMessages(errors.role_code)} />
            </Field>
          ) : null}
          {roleNeedsCareer(values.role_code) ? (
            <Field data-invalid={Boolean(errors.career_id)}>
              <FieldLabel htmlFor={`managed-edit-career-${user.id}`} required>
                Carrera
              </FieldLabel>
              <Select value={values.career_id ?? ""} onValueChange={(value) => form.setValue("career_id", value)} required>
                <SelectTrigger id={`managed-edit-career-${user.id}`}>
                  <SelectValue placeholder="Seleccione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {careers.map((career) => (
                      <SelectItem key={career.id} value={career.id}>
                        {career.nombre}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError errors={errorMessages(errors.career_id)} />
            </Field>
          ) : null}
          <FormDialogActions close={onCancel} processing={processing} disabled={unchanged} icon={Check} label="Guardar cambios" secondary={secondary} />
        </FieldGroup>
      </form>
      <Dialog
        open={removing !== null}
        onOpenChange={(value) => {
          if (!value) setRemoving(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quitar rol</DialogTitle>
            <DialogDescription>
              {user.nombre} deja de ser {shownRemoving?.name}
              {shownRemoving?.career_name ? ` de ${shownRemoving.career_name}` : ""}. Su cuenta y sus otros roles no cambian y el rol queda en el historial. Si es docente, sus
              paralelos quedan sin docente
            </DialogDescription>
          </DialogHeader>
          {removeError ? <FeedbackAlert message={removeError} /> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" disabled={removeProcessing} onClick={() => void removeRole()}>
              {removeProcessing ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" aria-hidden="true" />}
              Quitar rol
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CoordinatorReplacementConfirm message={replacement} processing={processing} onConfirm={() => void send(form.getValues(), true)} onCancel={() => setReplacement(null)} />
    </>
  )
}
