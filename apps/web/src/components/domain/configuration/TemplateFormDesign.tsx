"use client"

import { useRef, useState, type ChangeEvent } from "react"
import { Image as ImageIcon, ImageUp, Palette } from "lucide-react"
import type { TemplatePayload } from "@/api/template"
import { TemplateDesignPanelGroup, TemplateDesignTools, useTemplateLogo } from "@/components/domain/configuration/TemplateDesignTools"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { FieldDescription, FieldError } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import type { DocumentLayout, DocumentLayoutOptions, DocumentStyleDraft } from "@/lib/documentLayout"

type TemplateFormDesignButtonProps = {
  draft: TemplateDraft
  options?: DocumentLayoutOptions | null
  logos?: TemplatePayload["logos"]
  onLogoChange?: (logo: string) => void
}

type LogoGroupProps = { source: string; uploading: boolean; error: string | null; disabled: boolean; onFile: (event: ChangeEvent<HTMLInputElement>) => void }

function LogoGroup({ source, uploading, error, disabled, onFile }: LogoGroupProps) {
  const input = useRef<HTMLInputElement | null>(null)
  return (
    <TemplateDesignPanelGroup label="Logo" icon={ImageIcon}>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={source} alt="Logo de la universidad" className="h-12 w-auto object-contain" />
        <Button type="button" variant="outline" size="sm" disabled={disabled || uploading} onClick={() => input.current?.click()}>
          {uploading ? <Spinner data-icon="inline-start" /> : <ImageUp data-icon="inline-start" aria-hidden="true" />}
          Cambiar logo
        </Button>
        <input ref={input} type="file" accept="image/png" className="hidden" tabIndex={-1} aria-label="Cambiar el logo de la universidad" disabled={disabled || uploading} onChange={onFile} />
      </div>
      <FieldDescription>Imagen PNG. Se guarda al elegirla, sin pasar por «Guardar».</FieldDescription>
      {error ? <FieldError role="alert">{error}</FieldError> : null}
    </TemplateDesignPanelGroup>
  )
}

type TemplateFormDesignPanelProps = Omit<TemplateFormDesignButtonProps, never>

/** Logo, page, letter and colours of the document, shown inside a dialog the caller owns. */
export function TemplateFormDesignPanel({ draft, options, logos, onLogoChange }: TemplateFormDesignPanelProps) {
  const [logoError, setLogoError] = useState<string | null>(null)
  const logo = useTemplateLogo({ templateId: draft.templateId, onError: setLogoError, onChange: onLogoChange })
  const disabled = !draft.editable
  const changeLayout = useStableCallback((key: keyof DocumentLayout, value: string): void => draft.setLayout(key, value))
  const changeStyle = useStableCallback((style: DocumentStyleDraft, group: string): void => draft.setStyle(style, group))
  return (
    <div className="flex flex-col gap-6" data-form-design-panel>
      {logos ? <LogoGroup source={logo.uploaded ?? logos.institution} uploading={logo.uploading} error={logoError} disabled={disabled} onFile={(event) => void logo.change(event)} /> : null}
      <TemplateDesignTools options={options} layout={draft.layout} style={draft.style} disabled={disabled} onLayout={changeLayout} onStyle={changeStyle} />
    </div>
  )
}

export function TemplateFormDesignButton({ draft, options, logos, onLogoChange }: TemplateFormDesignButtonProps) {
  const [open, setOpen] = useState(false)
  const disabled = !draft.editable

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} data-form-design-button data-tour="template-design">
          <Palette data-icon="inline-start" aria-hidden="true" />
          Diseño
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-xl" data-form-design>
        <DialogHeader>
          <DialogTitle>Diseño del documento</DialogTitle>
          <DialogDescription>Los cambios se ven en «Vista previa»</DialogDescription>
        </DialogHeader>
        <TemplateFormDesignPanel draft={draft} options={options} logos={logos} onLogoChange={onLogoChange} />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Listo</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
