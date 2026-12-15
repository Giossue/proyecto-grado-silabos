"use client"

import * as React from "react"
import { Check, X } from "lucide-react"
import { cn } from "cn"
import { Switch as SwitchPrimitive } from "radix-ui"

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch relative inline-flex h-[18.4px] w-[32px] shrink-0 items-center rounded-full border border-transparent outline-hidden transition-control after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-ring data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-background pointer-events-none flex aspect-square h-full items-center justify-center rounded-full ring-0 transition-surface data-[state=checked]:translate-x-[calc(30px-100%)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground"
      >
        <Check aria-hidden="true" data-switch-icon="on" className="hidden size-2.5 stroke-[3] text-foreground group-data-[state=checked]/switch:block dark:text-background" />
        <X aria-hidden="true" data-switch-icon="off" className="hidden size-2.5 stroke-[3] text-foreground group-data-[state=unchecked]/switch:block dark:text-background" />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
