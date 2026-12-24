import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CurrentProcessCardSkeleton } from "@/components/domain/syllabus/CurrentProcessCard"

describe("CurrentProcessCardSkeleton", () => {
  it("con el proceso en curso anticipa los días que quedan; ya finalizado, no", () => {
    expect(render(<CurrentProcessCardSkeleton />).container.querySelector('[data-skeleton="process-term"]')).not.toBeNull()
    expect(render(<CurrentProcessCardSkeleton finished />).container.querySelector('[data-skeleton="process-term"]')).toBeNull()
  })
})
