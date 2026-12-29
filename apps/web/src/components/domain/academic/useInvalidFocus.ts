import { useEffect, useRef, useState, type RefObject } from "react"
import { focusWritable } from "@/lib/focusWritable"

const INVALID_FIELD = "[data-slot='field'][data-invalid='true']"

export function useInvalidFocus(): { form: RefObject<HTMLFormElement | null>; focusInvalid: () => void } {
  const form = useRef<HTMLFormElement>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (attempt === 0) return
    const field = form.current?.querySelector<HTMLElement>(INVALID_FIELD)
    if (field) focusWritable(field)
  }, [attempt])

  return { form, focusInvalid: () => setAttempt((count) => count + 1) }
}
