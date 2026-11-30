import { act, fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { CoordinationConvocation } from "@/api/dashboard"
import { ConvocationActions } from "@/components/domain/syllabus/ConvocationActions"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { setupChecklistState } from "@/state/setupChecklist"
import { flush, renderWithProviders } from "@/test/render"

const stubs = vi.hoisted(() => ({ openingOpen: false, opened: null as ((message: string, id: string) => void) | null }))

vi.mock("@/components/domain/syllabus/ConvocationOpeningDialog", () => ({
  ConvocationOpeningDialog: (props: { open?: boolean; onOpened?: (message: string, id: string) => void }) => {
    stubs.openingOpen = Boolean(props.open)
    stubs.opened = props.onOpened ?? null
    return <div />
  },
}))

afterEach(() => {
  document.body.innerHTML = ""
  stubs.opened = null
  vi.useRealTimers()
})

const openConvocation: CoordinationConvocation = { process_id: "p-1", period: "2026-2027", convocation_id: "c-1", can_open: false, state: "abierto", process_open: true }

describe("ConvocationActions", () => {
  it.each(["abierto", "cerrado"] as const)("con el proceso de sílabos %s no ofrece pausarlo ni reanudarlo", (state) => {
    const { container, unmount } = renderWithProviders(<ConvocationActions convocation={{ ...openConvocation, state }} />)

    expect(container.querySelector("button")).toBeNull()
    unmount()
  })

  it.each([
    ["si aún no se puede abrir, el botón sigue activo y abre «Antes de empezar»", false, 1, false],
    ["si ya se puede abrir, abre el formulario de apertura", true, 0, true],
  ])("%s", async (_case, canOpen, requested, formOpen) => {
    renderWithProviders(<ConvocationActions convocation={{ process_id: "p-1", period: "2026-2027", convocation_id: null, can_open: canOpen, state: null, process_open: true }} />)
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Abrir proceso de sílabos"))!
    const before = setupChecklistState.openRequests.value
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    await flush()
    expect(setupChecklistState.openRequests.value - before).toBe(requested)
    expect(stubs.openingOpen).toBe(formOpen)
  })

  it("avisa que abrió el proceso de sílabos cuando el modal de apertura terminó de cerrarse", async () => {
    vi.useFakeTimers()
    const onChanged = vi.fn()
    render(<ConvocationActions convocation={{ process_id: "p-1", period: "2026-2027", convocation_id: null, can_open: true, state: null, process_open: true }} onChanged={onChanged} />)

    await act(async () => {
      stubs.opened?.("Proceso de sílabos abierto.", "c-1")
      await Promise.resolve()
    })
    expect(onChanged).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DIALOG_EXIT_MS)
    })
    expect(onChanged.mock.calls).toEqual([["Proceso de sílabos abierto."]])
  })
})
