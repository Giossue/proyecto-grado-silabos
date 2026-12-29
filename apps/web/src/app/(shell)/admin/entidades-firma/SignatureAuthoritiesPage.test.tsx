import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { checkSignatureAuthorities, getSignatureAuthorities, type SignatureAuthorities } from "@/api/signatureAuthorities"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import SignatureAuthoritiesPage from "./SignatureAuthoritiesPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/signatureAuthorities", () => ({ getSignatureAuthorities: vi.fn(), checkSignatureAuthorities: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const answer = (changes: Partial<SignatureAuthorities> = {}): SignatureAuthorities => ({
  entities: [
    { name: "Security Data", certificates: 4, valid_to: "2039-04-07T22:15:57.000Z", state: "vigente" },
    { name: "Uanataca", certificates: 4, valid_to: "2027-01-10T10:00:00.000Z", state: "por_vencer" },
  ],
  checked_at: "2026-12-26T15:00:00.000Z",
  failed_at: null,
  missing: [],
  withdrawn: [],
  ...changes,
})

const text = (): string => document.body.textContent ?? ""
const checkNow = async (): Promise<void> => {
  fireEvent.click([...document.body.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Comprobar ahora")!)
  await flush()
}

describe("Entidades de firma", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    navigation.reset("/admin/entidades-firma")
    vi.mocked(getSignatureAuthorities).mockResolvedValue(answer())
  })

  it("lista las entidades con su estado y dice que coincide con la oficial", async () => {
    renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    expect(document.body.querySelector("h1")!.textContent).toBe("Entidades de firma")
    expect(text()).toContain("La lista coincide con la oficial de FirmaEC")
    expect([...document.body.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual([expect.stringMatching(/^Security Data.*Vigente$/), expect.stringMatching(/^Uanataca.*Por vencer$/)])
  })

  it("muestra lo que falta y lo retirado después de comprobar", async () => {
    vi.mocked(checkSignatureAuthorities).mockResolvedValue(answer({ missing: [{ entity: "Eclipsoft", name: "Eclipsoft Root CA" }], withdrawn: [{ entity: "Darkcam", name: "CA Root" }] }))
    renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    await checkNow()
    expect(toast.success).toHaveBeenCalledWith("Comprobación finalizada")
    expect(text()).toContain("La lista no coincide con la oficial de FirmaEC")
    expect(text()).toContain("Eclipsoft · Eclipsoft Root CA")
    expect(text()).toContain("Darkcam · CA Root")
  })

  it("avisa si la fuente oficial no responde y conserva la última comparación", async () => {
    vi.mocked(checkSignatureAuthorities).mockResolvedValue(answer({ failed_at: "2026-12-26T16:00:00.000Z" }))
    renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    await checkNow()
    expect(toast.error).toHaveBeenCalledWith("No se pudo comprobar la lista de entidades")
    expect(text()).toContain("La lista oficial no estuvo disponible")
    expect(text()).toContain("La lista coincide con la oficial de FirmaEC")
  })

  it("dice que aún no se ha comparado", async () => {
    vi.mocked(getSignatureAuthorities).mockResolvedValue(answer({ checked_at: null }))
    renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    expect(text()).toContain("La lista aún no se ha comparado con la oficial de FirmaEC")
    expect(text()).not.toContain("FirmaEC.")
  })

  it("no duplica el punto después de la hora", async () => {
    vi.mocked(getSignatureAuthorities).mockResolvedValue(answer({ failed_at: "2026-12-26T16:00:00.000Z" }))
    const view = renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    expect(text()).toMatch(/a\.\sm\. La comprobación se repetirá automáticamente/)
    expect(text()).not.toMatch(/m\.\./)
    view.unmount()

    vi.mocked(getSignatureAuthorities).mockResolvedValue(answer({ missing: [{ entity: "Eclipsoft", name: "Eclipsoft Root CA" }] }))
    renderWithProviders(<SignatureAuthoritiesPage />)
    await flush()
    expect(text()).toContain("La lista no coincide con la oficial de FirmaEC")
    expect(text()).not.toMatch(/m\.\./)
  })
})
