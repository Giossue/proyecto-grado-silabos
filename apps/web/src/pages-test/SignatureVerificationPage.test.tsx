import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import SignatureVerificationPage from "@/app/(auth)/verificar/firma/[codigo]/page"
import { ApiError } from "@/api/client"
import { getPublicSignature } from "@/api/signatures"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => ({ useParams: () => ({ codigo: "408a0a40cba349c690b4" }) }))
vi.mock("@/api/signatures", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/signatures")>()), getPublicSignature: vi.fn() }))

const signature = {
  code: "408a0a40cba349c690b4",
  role: "coordinacion" as const,
  holder: "JUAN CARLOS GAIBOR NARANJO",
  holder_identification: "17******63",
  issuer: "C=EC, O=PRUEBA LOCAL SIN VALIDEZ",
  serial: "04F531451651E491535F",
  signed_at: "2026-12-18T00:20:32+00:00",
  certificate_valid_until: "2026-12-30T13:42:09+00:00",
  subject: "Algoritmos y Lógica de Programación",
  subject_code: "SW-B1-001",
  parallel: "A",
  period: "ENERO-MAYO 2027",
  career: "Software",
}

describe("Verificación de firma", () => {
  it("muestra el firmante, el rol y el sílabo de la firma", async () => {
    vi.mocked(getPublicSignature).mockResolvedValue(signature)
    renderWithProviders(<SignatureVerificationPage />)

    expect(await screen.findByText("JUAN CARLOS GAIBOR NARANJO")).toBeInTheDocument()
    expect(screen.getByText("Firma válida")).toBeInTheDocument()
    expect(screen.getByText("17******63")).toBeInTheDocument()
    expect(screen.getByText("408a0a40cba349c690b4")).toBeInTheDocument()
    expect(screen.getByText("Coordinación")).toBeInTheDocument()
    expect(screen.getByText("Algoritmos y Lógica de Programación (SW-B1-001), paralelo A")).toBeInTheDocument()
    expect(getPublicSignature).toHaveBeenCalledWith("408a0a40cba349c690b4")
  })

  it("avisa cuando no existe una firma con ese código", async () => {
    vi.mocked(getPublicSignature).mockRejectedValue(new ApiError("No encontrada", 404))
    renderWithProviders(<SignatureVerificationPage />)

    expect(await screen.findByText("Firma no encontrada")).toBeInTheDocument()
  })

  it("avisa cuando la consulta falla por otra razón", async () => {
    vi.mocked(getPublicSignature).mockRejectedValue(new ApiError("Error", 500))
    renderWithProviders(<SignatureVerificationPage />)

    expect(await screen.findByText("No se pudo consultar la firma")).toBeInTheDocument()
  })
})
