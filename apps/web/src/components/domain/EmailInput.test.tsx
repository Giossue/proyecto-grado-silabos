import { fireEvent, render } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { EmailInput } from "@/components/domain/EmailInput"

function Harness() {
  const [value, setValue] = useState("")
  return <EmailInput aria-label="Correo" value={value} onChange={(next) => setValue(typeof next === "string" ? next : next.target.value)} />
}

describe("EmailInput", () => {
  it("se ve siempre en minúsculas y queda en minúsculas al salir del campo", () => {
    const { getByLabelText } = render(<Harness />)
    const input = getByLabelText("Correo") as HTMLInputElement
    expect(input.classList.contains("lowercase")).toBe(true)
    fireEvent.change(input, { target: { value: "ANA.Perez@UEB.edu.ec" } })
    fireEvent.blur(input)
    expect(input.value).toBe("ana.perez@ueb.edu.ec")
  })

  it("todo correo que se escribe usa este campo", () => {
    const sources = Object.entries(import.meta.glob<string>("/src/{app,components}/**/*.tsx", { query: "?raw", import: "default", eager: true })).filter(([path]) => !path.includes(".test."))
    const byHand = sources.filter(([path, code]) => !path.endsWith("/EmailInput.tsx") && (code.match(/<Input[^>]*type="email"[^>]*>/g) ?? []).some((input) => !input.includes("readOnly")))
    expect(byHand.map(([path]) => path)).toEqual([])
  })
})
