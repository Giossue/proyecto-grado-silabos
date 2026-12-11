"use client"

import { useEffect, useRef, type ComponentProps } from "react"
import { Input } from "@/components/ui/input"
import { guardNumber, type NumberSchema } from "@silabos/shared/lib/blocks/types"

export function GuardedNumberInput({ schema, ...props }: Omit<ComponentProps<typeof Input>, "ref"> & { schema: NumberSchema }) {
  const ref = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const input = ref.current
    if (!input) return
    const guard = (event: Event): void => guardNumber(event as InputEvent, schema)
    input.addEventListener("beforeinput", guard)
    return () => input.removeEventListener("beforeinput", guard)
  }, [schema])

  return <Input ref={ref} inputMode="decimal" {...props} />
}
