"use client"

import { Braces, Check, SlidersHorizontal, Table2, Undo2, type LucideIcon } from "lucide-react"
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react"
import type { AppliedSectionCode, AppliedTableCode, TemplatePayload } from "@/api/template"
import { TemplateBlockCode, type TemplateCodeTarget } from "@/components/domain/configuration/TemplateBlockCode"
import { INVALID_CONTROL, type BlockCode } from "@/components/domain/configuration/TemplateBlockProperties"
import { formVariables } from "@/components/domain/configuration/TemplateFormData"
import { TemplateLayoutDesigner } from "@/components/domain/configuration/TemplateLayoutDesigner"
import { SchemaProperties, type SchemaControlsContext } from "@/components/domain/configuration/TemplateSchemaControls"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { scrollBehavior } from "@/lib/motion"
import { isObject } from "@/lib/templateCode"
import { blockProperties } from "@/lib/templateSchema"

type TemplateFormTableMoreProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  draft: TemplateDraft
  kind: string
  name: string
  code: BlockCode
  variables?: TemplatePayload["variables"]
  disabled: boolean
}

type MorePartProps = { name: string; title: string; icon: LucideIcon; hint?: string; headingId: string; children: ReactNode }

function MorePart({ name, title, icon: Icon, hint, headingId, children }: MorePartProps) {
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3" data-more-part={name}>
      <h3 id={headingId} tabIndex={-1} className="flex items-center gap-2 text-base font-medium outline-none">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
        {title}
      </h3>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {children}
    </section>
  )
}

export function TemplateFormTableMore({ open, onOpenChange, draft, kind, name, code, variables, disabled }: TemplateFormTableMoreProps) {
  const id = useId()
  const container = useRef<HTMLFormElement>(null)
  const payload = useStableCallback(() => draft.payload())
  const applyTable = useStableCallback((table: AppliedTableCode): void => draft.applyTableCode(table))
  const applySection = useStableCallback((key: string, section: AppliedSectionCode): void => {
    draft.applySectionCode(key, section)
  })
  const { root, value, loaded, ready, failure, errors, applying } = code
  const target: TemplateCodeTarget = { kind: "table", key: kind, name: `Tabla «${name}»` }

  const headings = { propiedades: `${id}-propiedades`, tabla: `${id}-tabla`, codigo: `${id}-codigo` }

  const goTo = (headingId: string): void => {
    const heading = document.getElementById(headingId)
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView?.({ behavior: scrollBehavior(), block: "start" })
  }
  const goToCode = (): void => goTo(headings.codigo)
  const context: SchemaControlsContext | null = root
    ? { root, disabled, errors: errors.at, onCode: goToCode, props: value && isObject(value.propiedades) ? value.propiedades : {} }
    : null

  useEffect(() => {
    if (!open || !Object.keys(errors.at).length) return
    container.current?.querySelector<HTMLElement>(INVALID_CONTROL)?.focus()
  }, [errors, open])

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void code.apply()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-3xl" data-card-more>
        <DialogHeader>
          <DialogTitle>Más ajustes de la tabla «{name}»</DialogTitle>
          <DialogDescription>Cada parte se usa con su «Aplicar». Pulse «Guardar» para conservar los cambios.</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-6">
          <MorePart name="propiedades" title="Propiedades" icon={SlidersHorizontal} hint="Claves, tipos y mensajes de error." headingId={headings.propiedades}>
            <form ref={container} noValidate className="flex flex-col gap-4" onSubmit={submit}>
              {failure ? (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>
                    {failure}
                    {errors.rest.length ? (
                      <ul className="mt-1 list-disc pl-5 font-mono text-base">
                        {errors.rest.map((problem) => <li key={problem}>{problem}</li>)}
                      </ul>
                    ) : null}
                  </AlertDescription>
                </Alert>
              ) : null}
              {context && ready && value ? <SchemaProperties context={context} properties={blockProperties(context.root)} value={value} path="" onChange={code.setValue} /> : null}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={!loaded || applying} onClick={code.discard}>
                  <Undo2 data-icon="inline-start" aria-hidden="true" />
                  Descartar
                </Button>
                <Button type="submit" size="sm" disabled={!ready || applying || disabled}>
                  {applying ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
                  Aplicar
                </Button>
              </div>
            </form>
          </MorePart>

          <Separator />

          <MorePart name="tabla" title="Diseño de tabla" icon={Table2} headingId={headings.tabla}>
            <TemplateLayoutDesigner
              templateId={draft.templateId}
              targets={[target]}
              chosen={null}
              active={open}
              disabled={disabled}
              draft={payload}
              draftVersion={draft.version}
              variables={formVariables(draft, variables)}
              onChoose={() => {}}
              onTable={applyTable}
              onCode={goToCode}
              onProperties={() => goTo(headings.propiedades)}
            />
          </MorePart>

          <Separator />

          <MorePart name="codigo" title="Código" icon={Braces} hint="El JSON de la tabla. Úselo solo si lo de arriba no alcanza." headingId={headings.codigo}>
            <TemplateBlockCode
              templateId={draft.templateId}
              targets={[target]}
              active={open}
              disabled={disabled}
              draft={payload}
              draftVersion={draft.version}
              onSection={applySection}
              onTable={applyTable}
            />
          </MorePart>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">Cerrar</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
