import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import forge from "node-forge"
import type { ComponentType, ReactNode } from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import type { Session } from "@/api/session"
import type { SignaturePayload } from "@/api/signatures"
import { SignatureDialog, type StatementSigner } from "@/components/domain/syllabus/SignatureDialog"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import { sessionState } from "@/state/session"
import { flush } from "@/test/render"
import { confirmSignatureDialog, fillSignatureDialog } from "@/test/signatureDialog"

const fading = vi.hoisted(() => ({ enabled: false, close: null as ((open: boolean) => void) | null }))

vi.mock("@/components/ui/dialog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/dialog")>()
  const passthrough = <P extends { children?: ReactNode },>(Original: ComponentType<P>) =>
    function Passthrough(props: P) {
      return fading.enabled ? <div>{props.children}</div> : <Original {...props} />
    }
  function Dialog(props: { open?: boolean; onOpenChange?: (open: boolean) => void; children?: ReactNode }) {
    if (!fading.enabled) return <actual.Dialog {...props} />
    fading.close ??= props.onOpenChange ?? null
    return <div data-modal data-state={props.open ? "open" : "closed"}>{props.children}</div>
  }

  return {
    ...actual,
    Dialog,
    DialogContent: passthrough(actual.DialogContent),
    DialogHeader: passthrough(actual.DialogHeader),
    DialogTitle: passthrough(actual.DialogTitle),
    DialogDescription: passthrough(actual.DialogDescription),
    DialogFooter: passthrough(actual.DialogFooter),
    DialogClose: passthrough(actual.DialogClose),
  }
})

const statement = "silabos-ueb|silabo:s1|accion:aprobacion_coordinacion|huella:abc"

const mountDialog = (run: (sign: StatementSigner) => Promise<void>, onOpenChange = vi.fn()) =>
  render(<SignatureDialog open title="Firmar y enviar a biblioteca" confirmLabel="Firmar y enviar" run={run} onOpenChange={onOpenChange} />)

const dialogText = (): string => document.querySelector('[role="dialog"]')?.textContent ?? ""

describe("SignatureDialog", () => {
  let p12: Uint8Array
  beforeAll(() => {
    p12 = makeTestP12("COORDINACION DE PRUEBA", "clave")
  })
  afterEach(() => {
    sessionState.clear()
    fading.enabled = false
    fading.close = null
    document.body.innerHTML = ""
  })

  it("firma la declaración en el navegador y entrega la firma a la acción", async () => {
    let signature: SignaturePayload | null = null
    const run = vi.fn(async (sign: StatementSigner) => {
      signature = sign(statement)
    })
    const onOpenChange = vi.fn()
    const { unmount } = mountDialog(run, onOpenChange)
    await flush()

    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()

    expect(run).toHaveBeenCalledOnce()
    expect(signature!.statement).toBe(statement)
    const der = forge.util.decode64(signature!.cms)
    expect((forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(der, false)) as forge.pkcs7.PkcsSignedData).certificates).toHaveLength(1)
    expect(onOpenChange.mock.calls).toEqual([[false]])
    unmount()
  })

  const signedInAs = (name: string, holderCheck = "off"): void =>
    sessionState.replace({
      user: { id: "u1", name, email: "u1@ueb.edu.ec", email_verified: true, can_edit_identity: false },
      active_role: null,
      available_roles: [],
      institution: { today: "2027-01-15", timezone: "America/Guayaquil", holder_check: holderCheck },
    } satisfies Session)

  it("en una instalación de pruebas avisa, sin decir de quién es, y firma al continuar", async () => {
    signedInAs("Ana Pérez")
    const run = vi.fn(async (sign: StatementSigner) => {
      sign(statement)
    })
    const { unmount } = mountDialog(run)
    await flush()

    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()

    expect(run).not.toHaveBeenCalled()
    expect(dialogText()).toContain("Este certificado no corresponde a su cuenta. Es una instalación de pruebas: si es correcto, continúe.")
    expect(dialogText()).not.toContain("COORDINACION DE PRUEBA")
    expect(document.querySelector<HTMLButtonElement>('[data-testid="signature-form"] button[type="submit"]')!.disabled).toBe(false)

    await confirmSignatureDialog()
    expect(run).toHaveBeenCalledOnce()
    unmount()
  })

  it("en producción rechaza el certificado de otra persona, sin decir de quién es y sin dejar continuar", async () => {
    signedInAs("Ana Pérez", "when_registered")
    const run = vi.fn(async (sign: StatementSigner) => {
      sign(statement)
    })
    const { unmount } = mountDialog(run)
    await flush()

    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()
    await confirmSignatureDialog()

    expect(run).not.toHaveBeenCalled()
    expect(dialogText()).toContain("Este certificado no corresponde a su cuenta. Firme con su propia firma electrónica")
    expect(dialogText()).not.toContain("COORDINACION DE PRUEBA")
    unmount()
  })

  it("no avisa si el titular es el usuario, aunque cambien tildes, mayúsculas u orden", async () => {
    signedInAs("Prueba de Coordinación")
    const run = vi.fn(async (sign: StatementSigner) => {
      sign(statement)
    })
    const { unmount } = mountDialog(run)
    await flush()

    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()

    expect(run).toHaveBeenCalledOnce()
    expect(dialogText()).not.toContain("Este certificado no corresponde")
    unmount()
  })

  it("pide archivo y clave antes de firmar", async () => {
    const run = vi.fn()
    const { unmount } = mountDialog(run)
    await flush()

    expect(document.querySelector<HTMLButtonElement>('[data-testid="signature-form"] button[type="submit"]')!.disabled).toBe(true)
    expect(run).not.toHaveBeenCalled()
    unmount()
  })

  it("marca la clave incorrecta sin llamar a la acción", async () => {
    const run = vi.fn()
    const { unmount } = mountDialog(run)
    await flush()

    await fillSignatureDialog(p12, "otra")
    await confirmSignatureDialog()

    expect(dialogText()).toContain("La clave del certificado es incorrecta")
    expect(run).not.toHaveBeenCalled()
    unmount()
  })

  it("muestra el error de firma del servidor y queda abierto", async () => {
    const run = vi.fn(async (sign: StatementSigner) => {
      sign(statement)
      throw new ApiError("Datos inválidos", 422, { signature: ["El titular del certificado no coincide con su cuenta"] })
    })
    const onOpenChange = vi.fn()
    const { unmount } = mountDialog(run, onOpenChange)
    await flush()

    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()

    expect(dialogText()).toContain("El titular del certificado no coincide con su cuenta")
    expect(onOpenChange).not.toHaveBeenCalled()
    unmount()
  })

  it("al cerrar conserva el archivo y la clave mientras se desvanece, y los borra al volver a abrir", async () => {
    fading.enabled = true
    const view = (open: boolean) => <SignatureDialog open={open} title="Firmar y enviar a biblioteca" confirmLabel="Firmar y enviar" run={vi.fn()} onOpenChange={(value) => rerender(view(value))} />
    const { container, rerender, unmount } = render(view(true))
    await flush()
    await fillSignatureDialog(p12, "clave")
    act(() => fading.close?.(false))
    await flush()

    const submit = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('[data-testid="signature-form"] button[type="submit"]')!
    expect(container.querySelector("[data-modal]")!.getAttribute("data-state")).toBe("closed")
    expect(document.querySelector<HTMLInputElement>("#signature-password")!.value).toBe("clave")
    expect(submit().disabled).toBe(false)
    rerender(view(true))
    await flush()
    expect(document.querySelector<HTMLInputElement>("#signature-password")!.value).toBe("")
    expect(submit().disabled).toBe(true)
    unmount()
  })

  it("al pulsar el aviso de protección abre una ventana que explica qué se aplica, y se cierra con «Entendido»", async () => {
    const user = userEvent.setup()
    const { unmount } = mountDialog(vi.fn(), vi.fn())
    await flush()

    expect(screen.queryByTestId("signature-protection")).toBeNull()
    await user.click(screen.getByRole("button", { name: /Su firma está protegida/ }))
    const modal = await screen.findByTestId("signature-protection")
    expect(within(modal).getByText("Cómo se protege su firma")).toBeInTheDocument()
    expect(within(modal).getByText(/nunca el archivo \.p12 ni la clave/)).toBeInTheDocument()

    await user.click(within(modal).getByRole("button", { name: "Entendido" }))
    await flush()
    expect(screen.queryByTestId("signature-protection")).toBeNull()
    expect(screen.getByTestId("signature-form")).toBeInTheDocument()
    unmount()
  })

  it("con fecha: sale con hoy si cae en el periodo, la entrega a la acción y, fuera del periodo, sale vacía y no deja firmar", async () => {
    const run = vi.fn(async (sign: StatementSigner, _date: string) => void sign(statement))
    const view = (period: { starts_on: string; ends_on: string }) => (
      <SignatureDialog open title="Firmar y aprobar" confirmLabel="Firmar y aprobar" run={run} date={{ label: "Fecha de revisión", period }} onOpenChange={vi.fn()} />
    )
    const { unmount } = render(view({ starts_on: "2000-01-01", ends_on: "2999-12-31" }))
    await flush()
    expect(dialogText()).toContain("Fecha de revisión")
    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()
    expect(run).toHaveBeenCalledWith(expect.any(Function), expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    unmount()

    run.mockClear()
    const later = render(view({ starts_on: "2999-01-05", ends_on: "2999-05-28" }))
    await flush()
    await fillSignatureDialog(p12, "clave")
    expect(dialogText()).toContain("Elegir fecha")
    expect(document.querySelector<HTMLButtonElement>('[data-testid="signature-form"] button[type="submit"]')!.disabled).toBe(true)
    expect(run).not.toHaveBeenCalled()
    later.unmount()
  })

  it("si el servidor rechaza la fecha, lo dice debajo de la fecha", async () => {
    const run = vi.fn(async () => {
      throw new ApiError("Datos inválidos", 422, { fecha_revision: ["La fecha de revisión debe estar dentro del periodo: del 04/01/2027 al 28/05/2027."] })
    })
    const { unmount } = render(<SignatureDialog open title="Firmar y aprobar" confirmLabel="Firmar y aprobar" run={run} date={{ label: "Fecha de revisión" }} onOpenChange={vi.fn()} />)
    await flush()
    await fillSignatureDialog(p12, "clave")
    await confirmSignatureDialog()
    expect(dialogText()).toContain("debe estar dentro del periodo")
    unmount()
  })
})
