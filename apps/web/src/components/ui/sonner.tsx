"use client"

import * as React from "react"
import { cn } from "cn"
import { Loader2Icon, XIcon } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

import { ToastIcon } from "@/components/domain/ToastIcon"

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
      closeButton
      expand={expand}
      icons={{
        success: <ToastIcon kind="success" />,
        info: <ToastIcon kind="info" />,
        warning: <ToastIcon kind="warning" />,
        error: <ToastIcon kind="error" />,
        loading: <Loader2Icon data-slot="spinner" aria-hidden="true" className="size-4 animate-spin" />,
        close: <XIcon aria-hidden="true" className="size-4" />,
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
