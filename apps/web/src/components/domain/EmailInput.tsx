import type { ChangeEvent, ComponentProps } from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type EmailInputProps = Omit<ComponentProps<typeof Input>, "type" | "onChange"> & { onChange: (value: ChangeEvent<HTMLInputElement> | string) => void }

export function EmailInput({ className, onChange, onBlur, ...props }: EmailInputProps) {
  return (
    <Input
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      type="email"
      className={cn("lowercase placeholder:normal-case", className)}
      onChange={onChange}
      onBlur={(event) => {
        const written = event.target.value
        if (written !== written.toLowerCase()) onChange(written.toLowerCase())
        onBlur?.(event)
      }}
    />
  )
}
