"use client"

import { useRef, useState } from "react"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { prepareLogoFile } from "@/lib/logoPrepare"

const LOGO_HINT = "PNG, JPG o WebP. Se ajusta a 600 × 180 px con fondo transparente"

type FacultyLogoFieldProps = {
  inputId: string
  value: File | null
  onValueChange: (file: File | null) => void
  onValidationError?: (message: string | null) => void
  disabled?: boolean
  invalid?: boolean
  required?: boolean
}

/** Picks the faculty logo; it is fitted to 600 × 180 with a transparent background without asking anything. */
export function FacultyLogoField({ inputId, value, onValueChange, onValidationError, disabled, invalid, required }: FacultyLogoFieldProps) {
  const [source, setSource] = useState<File | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [previousValue, setPreviousValue] = useState(value)
  const run = useRef(0)

  if (value !== previousValue) {
    setPreviousValue(value)
    if (value === null && source !== null && message === null) setSource(null)
  }

  const pick = async (file: File | null): Promise<void> => {
    const turn = ++run.current
    setSource(file)
    setMessage(null)
    if (file === null) {
      onValueChange(null)
      return
    }
    try {
      const prepared = await prepareLogoFile(file)
      if (turn === run.current) onValueChange(prepared)
    } catch (reason) {
      if (turn !== run.current) return
      setMessage(reason instanceof Error ? reason.message : "No se pudo leer la imagen")
      onValueChange(null)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <FileDropzone
        value={source}
        onValueChange={(file) => void pick(file)}
        inputId={inputId}
        kind="image"
        hint={LOGO_HINT}
        maxBytes={10 * 1024 * 1024}
        disabled={disabled}
        invalid={invalid || message !== null}
        required={required && value === null}
        onValidationError={onValidationError}
      />
      {message ? (
        <p className="text-sm text-destructive-text" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}
