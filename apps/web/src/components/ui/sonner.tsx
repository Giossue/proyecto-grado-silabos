"use client"

import * as React from "react"
import { cn } from "cn"
import { IconCircleCheck, IconInfoCircle, IconLoader2, IconAlertOctagon, IconAlertTriangle, IconX } from "@tabler/icons-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

function Toaster({
  className,
  position = "top-center",
  expand = true,
  style,
  ...props
}: ToasterProps) {
  return (
    <Sonner
      className={cn("toaster group", className)}
      position={position}
      richColors
      expand={expand}
      icons={{
        success: <IconCircleCheck aria-hidden="true" className="size-4" />,
        info: <IconInfoCircle aria-hidden="true" className="size-4" />,
        warning: <IconAlertTriangle aria-hidden="true" className="size-4" />,
        error: <IconAlertOctagon aria-hidden="true" className="size-4" />,
        loading: <IconLoader2 aria-hidden="true" className="size-4 animate-spin" />,
        close: <IconX aria-hidden="true" className="size-4" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--success-bg": "var(--success)",
          "--success-text": "var(--success-foreground)",
          "--success-border": "var(--success)",
          "--warning-bg": "var(--warning)",
          "--warning-text": "var(--warning-foreground)",
          "--warning-border": "var(--warning)",
          "--info-bg": "var(--info)",
          "--info-text": "var(--info-foreground)",
          "--info-border": "var(--info)",
          "--error-bg": "var(--destructive)",
          "--error-text": "var(--destructive-foreground)",
          "--error-border": "var(--destructive)",
          "--border-radius": "var(--radius)",
          ...style,
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
