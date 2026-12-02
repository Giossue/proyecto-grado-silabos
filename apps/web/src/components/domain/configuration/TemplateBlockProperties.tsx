"use client"

import { Check, Undo2 } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { ApiError } from "@/api/client"
import { applyTemplateBlockCode, getTemplateBlockCode } from "@/api/template"
import type { AppliedTableCode, TemplateCodeCatalog, TemplateDraftPayload } from "@/api/template"
import { codeTargetId, templateSchemaQuery, type TemplateCodeTarget } from "@/components/domain/configuration/TemplateBlockCode"
import { SchemaProperties, type SchemaControlsContext } from "@/components/domain/configuration/TemplateSchemaControls"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { isObject, type JsonSchema } from "@/lib/templateCode"
import { blockProperties, controlPaths, placeErrors, type JsonObject, type PlacedErrors } from "@/lib/templateSchema"
import { toast } from "@/lib/toast"

type Loaded = { id: string; version: string; value: JsonObject; catalog: TemplateCodeCatalog }

type TemplateBlockPropertiesProps = {
  templateId: string
  targets: TemplateCodeTarget[]
  chosen: string | null
  active: boolean
  disabled: boolean
  draft: () => TemplateDraftPayload
  draftVersion: string
  onChoose: (id: string) => void
  onTable: (table: AppliedTableCode) => void
  onCode: () => void
}

const NO_ERRORS: PlacedErrors = { at: {}, rest: [] }
const INVALID_CONTROL = '[data-invalid="true"] :is(input, select, textarea, button[role="switch"], button[role="checkbox"], button)'

export function TemplateBlockProperties({ templateId, targets, chosen, active, disabled, draft, draftVersion, onChoose, onTable, onCode }: TemplateBlockPropertiesProps) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [value, setValue] = useState<JsonObject | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [errors, setErrors] = useState<PlacedErrors>(NO_ERRORS)
  const [applying, setApplying] = useState(false)
  const container = useRef<HTMLFormElement>(null)
  const target = targets.find((item) => codeTargetId(item) === chosen) ?? targets[0] ?? null
  const targetId = target ? codeTargetId(target) : null
  const schemaQuery = useQuery({ ...templateSchemaQuery, enabled: active })
  const root = (schemaQuery.data as JsonSchema | undefined) ?? null
  const dirty = loaded !== null && loaded.id === targetId && JSON.stringify(value) !== JSON.stringify(loaded.value)
  const stale = loaded === null || loaded.id !== targetId || (loaded.version !== draftVersion && !dirty)

  useEffect(() => {
    if (!active || !target || !stale) return
    let current = true
    const id = codeTargetId(target)
    getTemplateBlockCode(templateId, draft(), { table: target.key })
      .then((result) => {
        if (!current) return
        const code = isObject(result.code) ? (result.code as JsonObject) : {}
        setLoaded({ id, version: draftVersion, value: code, catalog: result.catalog })
        setValue(code)
        setFailure(null)
        setErrors(NO_ERRORS)
      })
      .catch((reason: unknown) => {
        if (!current) return
        setLoaded(null)
        setValue(null)
        setErrors(NO_ERRORS)
        setFailure(reason instanceof ApiError ? "No se pudieron mostrar las propiedades: corrija primero el borrador" : "No se pudieron mostrar las propiedades")
      })
    return () => {
      current = false
    }
  }, [active, target?.key, stale, templateId, draftVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!Object.keys(errors.at).length) return
    container.current?.querySelector<HTMLElement>(INVALID_CONTROL)?.focus()
  }, [errors])

  const discard = (): void => {
    if (!loaded) return
    setValue(loaded.value)
    setFailure(null)
    setErrors(NO_ERRORS)
  }

  const apply = async (): Promise<void> => {
    if (!target || !loaded || !value || applying || disabled) return
    setErrors(NO_ERRORS)
    setFailure(null)
    if (JSON.stringify(value) === JSON.stringify(loaded.value)) {
      toast.info("No hay cambios que aplicar")
      return
    }
    setApplying(true)
    try {
      const result = await applyTemplateBlockCode(templateId, draft(), { table: target.key }, value, loaded.catalog)
      if (result.table?.changed) onTable(result.table)
      setLoaded({ ...loaded, value })
      toast.success(result.table?.changed ? "Cambio aplicado. Guarde la plantilla para conservarlo" : "No hay cambios que aplicar")
    } catch (reason) {
      if (reason instanceof ApiError && root) {
        const placed = placeErrors(controlPaths(root, value), reason.errors, target.key)
        setErrors(placed)
        setFailure(Object.keys(placed.at).length || placed.rest.length ? "La tabla tiene errores y el borrador no cambió" : reason.message)
      } else {
        setFailure("No se pudieron aplicar los cambios")
      }
    } finally {
      setApplying(false)
    }
  }

  if (!target) return null

  const context: SchemaControlsContext | null = root ? { root, disabled, errors: errors.at, onCode } : null

  return (
    <form
      ref={container}
      noValidate
      aria-label={`Propiedades de ${target.name}`}
      className="flex min-w-0 flex-1 flex-col gap-3"
      data-block-properties={targetId}
      onSubmit={(event) => {
        event.preventDefault()
        void apply()
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {targets.length > 1 ? (
          <NativeSelect aria-label="Tabla de las propiedades" value={targetId ?? ""} onChange={(event) => onChoose(event.target.value)} data-properties-target>
            {targets.map((item) => (
              <NativeSelectOption key={codeTargetId(item)} value={codeTargetId(item)}>{item.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <span className="text-base font-medium" data-properties-target>{target.name}</span>
        )}
        <span className="text-base text-muted-foreground">Cambie los datos y pulse «Aplicar». Se guarda con «Guardar».</span>
        <span className="flex-1" />
        <Button type="button" variant="outline" size="sm" disabled={!loaded || applying} onClick={discard} data-properties-discard>
          <Undo2 data-icon="inline-start" aria-hidden="true" />
          Descartar
        </Button>
        <Button type="submit" size="sm" disabled={!loaded || applying || disabled} data-properties-apply>
          {applying ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
          Aplicar
        </Button>
      </div>
      {failure ? (
        <Alert variant="destructive" role="alert" data-properties-errors>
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
      {context && loaded && value && loaded.id === targetId ? (
        <div className="flex max-w-2xl flex-col gap-4">
          <SchemaProperties context={context} properties={blockProperties(context.root)} value={value} path="" onChange={setValue} />
        </div>
      ) : failure ? null : (
        <div className="flex max-w-2xl flex-col gap-3" data-properties-loading>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </form>
  )
}
