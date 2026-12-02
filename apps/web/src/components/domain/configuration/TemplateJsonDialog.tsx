"use client"

import dynamic from "next/dynamic"
import { Download, FileUp, Save, TriangleAlert } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { ApiError } from "@/api/client"
import { getTemplateDraftImpact, importTemplateJson, type TemplateDraftImpact } from "@/api/template"
import { templateSchemaQuery } from "@/components/domain/configuration/TemplateBlockCode"
import { TemplateImpactDialog } from "@/components/domain/configuration/TemplateImpactDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useOpened } from "@/composables/useModelOpen"
import { downloadJson } from "@/lib/downloadJson"
import { readableJson } from "@/lib/readableJson"
import { partSchema, type JsonSchema } from "@/lib/templateCode"
import { templateJsonQuery } from "@/queries/template"

const TemplateCodeEditor = dynamic(() => import("@/components/domain/configuration/TemplateCodeEditor").then((module) => module.TemplateCodeEditor), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />,
})
const UNCOUNTED: TemplateDraftImpact = { affected: true, counted: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] }

type TemplateJsonDialogProps = {
  templateId: string
  locked: boolean
  unsaved?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported?: () => void
}

export function TemplateJsonDialog({ templateId, locked, unsaved = false, open, onOpenChange, onImported }: TemplateJsonDialogProps) {
  const [text, setText] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const [impact, setImpact] = useState<TemplateDraftImpact | null>(null)
  const [pending, setPending] = useState<unknown>(null)
  const queryClient = useQueryClient()
  const schemaQuery = useQuery({ ...templateSchemaQuery, enabled: open })
  const schema = schemaQuery.data ? partSchema(schemaQuery.data as JsonSchema, "template") : null
  const fileInput = useRef<HTMLInputElement | null>(null)
  const canApply = !locked && !loading && !saving && text.trim() !== "" && (!unsaved || discarding)

  useOpened(open, () => {
    setLoading(true)
    setFailure(null)
    setProblems([])
    setDiscarding(false)
    setImpact(null)
    setPending(null)
  }, true)

  useEffect(() => {
    if (!open) return
    let current = true
    queryClient
      .fetchQuery(templateJsonQuery(templateId))
      .then((json) => {
        if (current) setText(readableJson(json))
      })
      .catch((reason: unknown) => {
        if (current) setFailure(reason instanceof ApiError ? reason.message : "No se pudo leer la plantilla")
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [open, queryClient, templateId])

  const apply = async (): Promise<void> => {
    if (!canApply) return
    setFailure(null)
    setProblems([])
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (reason) {
      setFailure(`El JSON no es válido: ${reason instanceof Error ? reason.message : "error de sintaxis"}`)
      return
    }
    setSaving(true)
    let rehearsal: TemplateDraftImpact
    try {
      rehearsal = await getTemplateDraftImpact(templateId, parsed as Record<string, unknown>)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 422) {
        refused(reason)
        setSaving(false)
        return
      }
      rehearsal = UNCOUNTED
    }
    if (rehearsal.affected) {
      setPending(parsed)
      setImpact(rehearsal)
      setSaving(false)
      return
    }
    await replace(parsed)
  }

  const refused = (reason: unknown): void => {
    if (reason instanceof ApiError) {
      const found = Object.entries(reason.errors).flatMap(([path, messages]) => messages.map((message) => `${path}: ${message}`))
      setProblems(found)
      setFailure(found.length === 0 ? reason.message : "La plantilla tiene errores y no se cambió nada")
    } else {
      setFailure("No se pudo importar la plantilla")
    }
  }

  const replace = async (document: unknown): Promise<void> => {
    setSaving(true)
    try {
      await importTemplateJson(templateId, document)
      onOpenChange(false)
      onImported?.()
    } catch (reason) {
      refused(reason)
    } finally {
      setSaving(false)
    }
  }

  const confirmImpact = (): void => {
    const document = pending
    setImpact(null)
    setPending(null)
    void replace(document)
  }

  const cancelImpact = (): void => {
    setImpact(null)
    setPending(null)
  }

  const readFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setText(await file.text())
    setProblems([])
    setFailure(null)
    input.value = ""
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Plantilla como JSON</DialogTitle>
          <DialogDescription>Muestra la plantilla guardada. Descárguela o cargue una desde un archivo</DialogDescription>
        </DialogHeader>
        {unsaved && !locked ? (
          <Alert data-unsaved-warning>
            <TriangleAlert aria-hidden="true" />
            <AlertDescription className="flex flex-col gap-2">
              <span>Tiene cambios sin guardar en el editor: al aplicar el JSON se descartan.</span>
              <Field orientation="horizontal">
                <Checkbox id="template-json-discard" checked={discarding} disabled={saving} data-discard-unsaved onCheckedChange={(checked) => setDiscarding(checked === true)} />
                <FieldLabel htmlFor="template-json-discard" className="font-normal">Descartar los cambios sin guardar del editor</FieldLabel>
              </Field>
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading || text.trim() === ""} onClick={() => downloadJson(text, "plantilla-silabo.json")}>
            <Download data-icon="inline-start" aria-hidden="true" />
            Descargar
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={locked || loading} onClick={() => fileInput.current?.click()}>
            <FileUp data-icon="inline-start" aria-hidden="true" />
            Cargar archivo
          </Button>
          <Input ref={fileInput} type="file" accept="application/json,.json" className="hidden" tabIndex={-1} aria-label="Archivo JSON de la plantilla" onChange={(event) => void readFile(event)} />
          {loading ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner />
              Cargando…
            </span>
          ) : null}
        </div>
        <div className="h-96">
          {loading ? <Skeleton className="h-full w-full" /> : <TemplateCodeEditor value={text} onChange={setText} schema={schema} label="JSON de la plantilla" readOnly={locked} className="h-full" />}
        </div>
        {failure ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {failure}
              {problems.length ? (
                <ScrollArea className="mt-2 [&>[data-slot=scroll-area-viewport]]:max-h-40">
                  <ul className="list-disc pl-5 font-mono text-xs">
                    {problems.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                </ScrollArea>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" disabled={!canApply} onClick={() => void apply()}>
            {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
            Aplicar y reemplazar
          </Button>
        </DialogFooter>
        <TemplateImpactDialog impact={impact} onConfirm={confirmImpact} onCancel={cancelImpact} />
      </DialogContent>
    </Dialog>
  )
}
