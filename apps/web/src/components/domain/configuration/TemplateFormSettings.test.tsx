import { act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { buttonIn, mountCard, openSettings } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { draftPayload } from "@/components/domain/configuration/templateDraftState"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { LIST_KIND, emptyResponse } from "@silabos/shared/lib/responseKinds"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateForm: vi.fn(),
  saveTemplateForm: vi.fn(),
  getTemplateFormImpact: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const listing: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "temas", label: "Temas", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph", content: [emptyResponse(LIST_KIND, [], { minEntries: 2 })] }] } },
  ] }],
}
const serialized = (value: unknown): string => JSON.stringify(value)
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => serialized(call[1]))
const settings = (id: string): HTMLElement | null => body().querySelector<HTMLElement>(`[data-card-settings="${id}"]`)

describe("Constructor en tarjetas: ajustes de la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.getTemplateFormImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("sin tocar nada, abrir y cerrar «Más ajustes…» deja las peticiones con la plantilla sin cambios", async () => {
    const expected = serialized(draftPayload({ sections: listing.sections, title: listing.titleBlock.text, layout: layoutOf(listing.layout), style: styleDraftOf(templateRuntime().definition?.document), variables: null, presets: null }, listing.titleBlock.text))

    const cards = await mountCard({ template: listing, fieldId: "f1" })
    await openSettings("f1")
    expect(settings("f1")).toBeTruthy()
    await click(buttonIn(settings("f1")!, "Cerrar"))
    expect(settings("f1")).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().save())
    await settle()

    expect(serialized(cards.payload())).toBe(expected)
    const form = serialized(formFromSections(listing.sections))
    expect(sentBodies(templateApi.getTemplateFormImpact)).toEqual([form])
    expect(sentBodies(templateApi.saveTemplateForm)).toEqual([form])
    cards.unmount()
  })
})
