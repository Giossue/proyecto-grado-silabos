"use client"

import { useRef, useState, type ChangeEvent, type ReactNode } from "react"
import { Image as ImageIcon, ImageUp, TextCursorInput, type LucideIcon } from "lucide-react"
import { uploadTemplateLogo, type TemplatePayload } from "@/api/template"
import { apiMessage } from "@/components/domain/configuration/templateStructure"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { FieldDescription, FieldError, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/lib/toast"

type TemplateFormDesignPanelProps = {
  draft: TemplateDraft
  logos?: TemplatePayload["logos"]
  onLogoChange?: (logo: string) => void
}

type TemplateLogoOptions = { templateId: string; onError: (message: string | null) => void; onChange?: (logo: string) => void }

function useTemplateLogo({ templateId, onError, onChange }: TemplateLogoOptions) {
  const [uploaded, setUploaded] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const change = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file || uploading) return
    setUploading(true)
    onError(null)
    try {
      const logo = (await uploadTemplateLogo(templateId, file)).logo
      setUploaded(logo)
      onChange?.(logo)
      toast.success("Logo actualizado")
    } catch (reason) {
      onError(apiMessage(reason, "No se pudo cambiar el logo"))
    } finally {
      setUploading(false)
    }
  }
  return { uploaded, uploading, change }
}

function DesignGroup({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <FieldSet data-design-group={label} className="gap-3">
      <FieldLegend variant="label" className="mb-0 flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
        {label}
      </FieldLegend>
      {children}
    </FieldSet>
  )
}

type LogoGroupProps = { source: string; uploading: boolean; error: string | null; disabled: boolean; onFile: (event: ChangeEvent<HTMLInputElement>) => void }

function LogoGroup({ source, uploading, error, disabled, onFile }: LogoGroupProps) {
  const input = useRef<HTMLInputElement | null>(null)
  return (
    <DesignGroup label="Logo" icon={ImageIcon}>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={source} alt="Logo de la universidad" className="h-12 w-auto object-contain" />
        <Button type="button" variant="outline" size="sm" className="ml-auto" disabled={disabled || uploading} onClick={() => input.current?.click()}>
          {uploading ? <Spinner data-icon="inline-start" /> : <ImageUp data-icon="inline-start" aria-hidden="true" />}
          Cambiar logo
        </Button>
        <input ref={input} type="file" accept="image/png" className="hidden" tabIndex={-1} aria-label="Cambiar el logo de la universidad" disabled={disabled || uploading} onChange={onFile} />
      </div>
      <FieldDescription>Imagen PNG. Se guarda al elegirla, sin pasar por «Guardar»</FieldDescription>
      {error ? <FieldError role="alert">{error}</FieldError> : null}
    </DesignGroup>
  )
}

/** Logo and the text a blank answer shows, inside the «Ajustes» window the caller owns. */
export function TemplateFormDesignPanel({ draft, logos, onLogoChange }: TemplateFormDesignPanelProps) {
  const [logoError, setLogoError] = useState<string | null>(null)
  const logo = useTemplateLogo({ templateId: draft.templateId, onError: setLogoError, onChange: onLogoChange })
  const disabled = !draft.editable
  const style = draft.style
  return (
    <div className="flex flex-col gap-6" data-form-design-panel>
      {logos ? <LogoGroup source={logo.uploaded ?? logos.institution} uploading={logo.uploading} error={logoError} disabled={disabled} onFile={(event) => void logo.change(event)} /> : null}
      {style ? (
        <DesignGroup label="Respuesta en blanco" icon={TextCursorInput}>
          <Input id="template-style-empty_text" aria-label="Respuesta en blanco" value={style.empty_text} maxLength={120} disabled={disabled} onChange={(event) => draft.setStyle({ ...style, empty_text: event.target.value }, "design-empty_text")} />
          <FieldDescription>Lo que sale en el documento cuando el docente no responde</FieldDescription>
        </DesignGroup>
      ) : null}
    </div>
  )
}
