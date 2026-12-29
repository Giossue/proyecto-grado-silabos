"use client"

import { Building2, LogIn } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"
import { getAuthProviders, login } from "@/api/session"
import { PasswordInput } from "@/components/PasswordInput"
import { TextLink } from "@/components/TextLink"
import { EmailInput } from "@/components/domain/EmailInput"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { AuthSplitLayout } from "@/layouts/auth/AuthSplitLayout"
import { consumeIntendedRoute } from "@/lib/intended-route"
import { paths, roleEntry } from "@/lib/routes"
import { forgetEditorDocuments } from "@/lib/editorDocuments"
import { IDLE_NOTICE } from "@/lib/sessionActivity"
import { applyApiErrors, errorMessages, serverMessage, useSchemaForm } from "@/lib/forms"
import { toast } from "@/lib/toast"
import { loginSchema, type LoginValues } from "@silabos/shared/schemas/auth"
import { sessionState } from "@/state/session"

/** Solo estos avisos llegan por la dirección: cualquier otro texto lo habría escrito un tercero. */
const WELCOME_NOTICES = new Set(["Cuenta activada. Ya puede iniciar sesión.", "Contraseña restablecida. Ya puede iniciar sesión."])

const LOGIN_NOTICES = new Map([
  [IDLE_NOTICE, "Su sesión se cerró por inactividad. Ingrese de nuevo."],
  ["keycloak_sin_cuenta", "Su cuenta institucional no tiene acceso al sistema. Solicítelo a Administración."],
  ["keycloak_sin_correo", "Keycloak no proporcionó un correo institucional. Comuníquese con Administración."],
  ["keycloak_error", "No se pudo ingresar con la cuenta institucional. Intente de nuevo."],
])

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const statusValues = searchParams.getAll("status")
  const status = statusValues.length === 1 ? statusValues[0] : null
  const notice = LOGIN_NOTICES.get(searchParams.get("error") ?? "")
  const [keycloak, setKeycloak] = useState(false)
  const form = useSchemaForm(loginSchema, { defaultValues: { email: "", password: "" } })
  const { errors, isSubmitting: processing } = form.formState

  useEffect(() => void forgetEditorDocuments(), [])

  useEffect(() => {
    if (status && WELCOME_NOTICES.has(status)) toast.success(status)
  }, [status])

  useEffect(() => {
    let active = true
    getAuthProviders()
      .then((providers) => { if (active) setKeycloak(providers.keycloak === true) })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const submit = async ({ email, password }: LoginValues): Promise<void> => {
    try {
      const result = await login(email, password)
      sessionState.replace(result)
      router.replace(consumeIntendedRoute() ?? roleEntry(result.active_role?.code))
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudo iniciar sesión", aliases: { correo_electronico: "email" } })
    }
  }

  const error = serverMessage(errors) ?? notice

  return (
    <AuthSplitLayout title="Iniciar sesión">
      {error ? <FeedbackAlert message={error} appearance="plain" /> : null}
      <form className="flex flex-col gap-6" onSubmit={form.handleSubmit(submit)}>
        <FieldGroup>
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="email" required>Correo institucional</FieldLabel>
                <EmailInput {...field} id="email" aria-required="true" autoComplete="username" placeholder="Ej. nombre@ueb.edu.ec" aria-invalid={fieldState.invalid} />
                <FieldError errors={errorMessages(fieldState.error)} />
              </Field>
            )}
          />
          <Controller
            name="password"
            control={form.control}
            render={({ field: { onChange, ...field }, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-center justify-between">
                  <FieldLabel htmlFor="password" required>Contraseña</FieldLabel>
                  <TextLink href={paths.passwordRecovery} className="text-sm">¿Olvidó su contraseña?</TextLink>
                </div>
                <PasswordInput {...field} id="password" onValueChange={onChange} aria-required="true" autoComplete="current-password" placeholder="Contraseña" aria-invalid={fieldState.invalid} />
                <FieldError errors={errorMessages(fieldState.error)} />
              </Field>
            )}
          />
          <Button type="submit" className="mt-4 w-full" disabled={processing} data-test="login-button">
            {processing ? <Spinner data-icon="inline-start" /> : <LogIn data-icon="inline-start" aria-hidden="true" />}
            Ingresar
          </Button>
        </FieldGroup>
      </form>
      {keycloak ? (
        <Button asChild variant="outline" className="h-auto min-h-(--control-height) w-full py-1 text-center whitespace-normal" data-test="keycloak-login-button">
          <a href="/auth/keycloak">
            <Building2 data-icon="inline-start" aria-hidden="true" />
            Ingresar con cuenta institucional
          </a>
        </Button>
      ) : null}
      <TextLink href={paths.publicSyllabi} className="self-center text-sm">Explorar sílabos</TextLink>
    </AuthSplitLayout>
  )
}
