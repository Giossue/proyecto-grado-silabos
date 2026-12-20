"use client"

import { ChevronRight, FileSignature, ShieldCheck, TriangleAlert } from "lucide-react"
import { useState, type ReactNode } from "react"
import { ApiError } from "@/api/client"
import type { SignaturePayload } from "@/api/signatures"
import { DatePicker } from "@/components/DatePicker"
import { PasswordInput } from "@/components/PasswordInput"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { SERVER_ERROR, fieldMessage, serverMessage, useSchemaForm } from "@/lib/forms"
import { sameHolderName } from "@/lib/signature/holderName"
import { defaultSigningDate, isSigningDateValid, type PeriodDates } from "@/lib/signingDate"
import { useSession } from "@/state/session"
import { signingFormSchema } from "@silabos/shared/schemas/signature"

export type StatementSigner = (statement: string) => SignaturePayload

/** La fecha que el firmante elige: entre el inicio y el fin del periodo del sílabo; sale con hoy si cae dentro. */
export type SigningDate = { label: string; period?: PeriodDates | null }

type SignatureDialogProps = {
  title: string
  confirmLabel: string
  run: (sign: StatementSigner, date: string) => Promise<void>
  /** Si se da, la ventana pide esa fecha, obligatoria, arriba del archivo de firma. */
  date?: SigningDate
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Datos que se piden junto con la firma (por ejemplo, la fecha de revisión), arriba del archivo. */
  children?: ReactNode
  /** Falso mientras falte algo de `children`: no deja firmar. */
  ready?: boolean
}

const CERTIFICATE_CODES = ["invalid_file", "no_key", "expired", "not_yet_valid"]

const PROTECTIONS: [string, string][] = [
  ["Su archivo y su clave no salen de su equipo", "La firma se calcula en este navegador; al servidor solo llega la firma, nunca el archivo .p12 ni la clave."],
  ["La firma es de este sílabo", "Firma una huella (SHA-256) del contenido exacto que revisó; no sirve para otro sílabo ni si el contenido cambia."],
  ["Se verifica en el servidor", "Se comprueba la firma, que el certificado no esté vencido y que lo haya emitido una entidad reconocida."],
  ["Queda registrada", "Se guarda con el certificado y la fecha, para poder comprobarla después."],
]

type HolderWarning = { file: File; password: string }

/** No dice de quién es el certificado: es un dato de otra persona. */
const NOT_YOUR_CERTIFICATE = "Este certificado no corresponde a su cuenta. Firme con su propia firma electrónica"

export function SignatureDialog({ title, confirmLabel, run, open, onOpenChange, date: dateSpec, children, ready = true }: SignatureDialogProps) {
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const form = useSchemaForm(signingFormSchema, { defaultValues: { certificate: null, password: "" } })
  const { errors: formErrors, isSubmitting: working } = form.formState
  const certificate = form.watch("certificate") ?? null
  const password = form.watch("password") ?? ""
  const errors = { certificate: fieldMessage(formErrors, "certificate"), password: fieldMessage(formErrors, "password"), general: serverMessage(formErrors) }
  const session = useSession().session
  const userName = session?.user.name ?? ""
  const testInstallation = session?.institution?.holder_check === "off"
  const [warning, setWarning] = useState<HolderWarning | null>(null)
  const [protectionOpen, setProtectionOpen] = useState(false)
  const today = useInstitutionToday()
  const [signingDate, setSigningDate] = useState(() => (dateSpec ? defaultSigningDate(today, dateSpec.period) : ""))
  const [dateError, setDateError] = useState<string | null>(null)
  const dateReady = !dateSpec || isSigningDateValid(signingDate, dateSpec.period)
  const holderWarning = warning && warning.file === certificate && warning.password === password ? warning : null
  useOpened(isOpen, () => {
    form.reset({ certificate: null, password: "" })
    setWarning(null)
    setDateError(null)
    setSigningDate(dateSpec ? defaultSigningDate(today, dateSpec.period) : "")
  })

  const pickCertificate = (file: File | null): void => {
    form.setValue("certificate", file)
    form.clearErrors("certificate")
  }

  const invalidCertificate = (message: string | null): void => {
    if (message) form.setError("certificate", { type: "client", message })
  }

  const submit = form.handleSubmit(async ({ certificate: file, password: key }) => {
    if (!file) return
    const [{ signStatement }, { readCertificate, SignatureError }] = await Promise.all([import("@/lib/signature/signStatement"), import("@/lib/signature/certificate")])
    const p12 = new Uint8Array(await file.arrayBuffer())
    try {
      const { holder } = readCertificate(p12, key)
      if (userName && !sameHolderName(holder, userName)) {
        if (!testInstallation) {
          form.setError("certificate", { type: "client", message: NOT_YOUR_CERTIFICATE })
          return
        }
        if (holderWarning === null) {
          setWarning({ file, password: key })
          return
        }
      }
      await run((statement) => signStatement({ statement, p12, password: key }).signature, signingDate)
      setOpen(false)
    } catch (reason) {
      if (reason instanceof SignatureError) {
        if (reason.code === "wrong_password") form.setError("password", { type: "server", message: reason.message })
        else if (CERTIFICATE_CODES.includes(reason.code)) form.setError("certificate", { type: "server", message: reason.message })
        else form.setError(SERVER_ERROR, { type: "server", message: reason.message })
      } else if (reason instanceof ApiError) {
        const dateFailure = Object.entries(reason.errors).find(([name]) => name.startsWith("fecha"))?.[1][0]
        if (dateFailure) setDateError(dateFailure)
        const signatureError = Object.entries(reason.errors).find(([name]) => name === "signature" || name.startsWith("signature"))?.[1][0]
        if (!dateFailure) form.setError(SERVER_ERROR, { type: "server", message: signatureError ?? reason.message })
      } else {
        form.setError(SERVER_ERROR, { type: "server", message: "No se pudo firmar. Intente de nuevo" })
      }
    }
  })

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">Firme con su certificado de firma electrónica (.p12 o .pfx).</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" data-testid="signature-form" onSubmit={(event) => void submit(event)} noValidate>
          {children}
          {dateSpec ? (
            <Field data-invalid={Boolean(dateError)}>
              <FieldLabel htmlFor="signing-date" required>
                {dateSpec.label}
              </FieldLabel>
              <DatePicker
                id="signing-date"
                required
                value={signingDate}
                onValueChange={(value) => {
                  setSigningDate(value)
                  setDateError(null)
                }}
                minValue={dateSpec.period?.starts_on}
                maxValue={dateSpec.period?.ends_on}
                ariaInvalid={Boolean(dateError)}
                disabled={working}
              />
              {dateError ? <FieldError errors={[dateError]} /> : null}
            </Field>
          ) : null}
          <Field data-invalid={Boolean(errors.certificate)}>
            <FieldLabel htmlFor="signature-certificate" required>
              Archivo de firma (.p12 o .pfx)
            </FieldLabel>
            <FileDropzone
              value={certificate}
              inputId="signature-certificate"
              kind="certificate"
              maxBytes={5 * 1024 * 1024}
              disabled={working}
              invalid={Boolean(errors.certificate)}
              onValueChange={pickCertificate}
              onValidationError={invalidCertificate}
            />
            {errors.certificate ? <FieldError errors={[errors.certificate]} /> : null}
          </Field>
          <Field data-invalid={Boolean(errors.password)}>
            <FieldLabel htmlFor="signature-password" required>
              Clave de la firma
            </FieldLabel>
            <PasswordInput id="signature-password" value={password} onValueChange={(value) => form.setValue("password", value)} autoComplete="off" aria-invalid={Boolean(errors.password)} />
            {errors.password ? <FieldError errors={[errors.password]} /> : null}
          </Field>
          <button
            type="button"
            className="group flex w-full items-center gap-2 rounded-md bg-muted/50 p-3 text-left text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onClick={() => setProtectionOpen(true)}
          >
            <ShieldCheck className="size-4 shrink-0 text-success-soft-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 group-hover:underline">Su firma está protegida: nada sale de su equipo</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
          {holderWarning ? (
            <Alert role="status" className="bg-notice text-notice-foreground ring-notice-border [&>svg]:text-warning-soft-foreground">
              <TriangleAlert aria-hidden="true" />
              <AlertDescription className="text-notice-foreground">
                Este certificado no corresponde a su cuenta. Es una instalación de pruebas: si es correcto, continúe.
              </AlertDescription>
            </Alert>
          ) : null}
          {errors.general ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{errors.general}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={working}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={working || !certificate || !password || !ready || !dateReady}>
              {working ? <Spinner data-icon="inline-start" /> : <FileSignature data-icon="inline-start" aria-hidden="true" />}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
        <Dialog open={protectionOpen} onOpenChange={setProtectionOpen}>
          <DialogContent data-testid="signature-protection" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>Cómo se protege su firma</DialogTitle>
            </DialogHeader>
            <ul className="flex flex-col gap-3 text-sm">
              {PROTECTIONS.map(([title, text]) => (
                <li key={title} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success-soft-foreground" aria-hidden="true" />
                  <span>
                    <span className="font-medium">{title}. </span>
                    <span className="text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button">Entendido</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
