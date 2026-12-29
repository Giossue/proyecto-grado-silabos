"use client"

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { cn } from "@/lib/utils"

type AlertProps = ComponentProps<typeof Alert>

type FeedbackAlertProps = {
  message: string
  title?: string
  variant?: AlertProps["variant"]
  appearance?: AlertProps["appearance"]
  className?: string
  children?: ReactNode
}

export function FeedbackAlert({ message, title, variant = "destructive", appearance = "default", className, children }: FeedbackAlertProps) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" })
  }, [message])

  return (
    <Alert ref={box} variant={variant} appearance={appearance} className={cn("scroll-my-4", className)}>
      {title ? <AlertTitle>{title}</AlertTitle> : null}
      <AlertDescription>{message}{children}</AlertDescription>
    </Alert>
  )
}
