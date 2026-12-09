"use client"

import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { ApiError } from "@/api/client"
import { applyTemplateBlockCode, getTemplateBlockCode } from "@/api/template"
import type { AppliedTableCode, TemplateCodeCatalog, TemplateDraftPayload } from "@/api/template"
import { codeTargetId, templateSchemaQuery, type TemplateCodeTarget } from "@/components/domain/configuration/TemplateBlockCode"
import { isObject, type JsonSchema } from "@/lib/templateCode"
import { controlPaths, placeErrors, type JsonObject, type PlacedErrors } from "@/lib/templateSchema"
import { toast } from "@/lib/toast"

type Loaded = { id: string; version: string; value: JsonObject; catalog: TemplateCodeCatalog }

type BlockCodeOptions = {
  templateId: string
  target: TemplateCodeTarget | null
  active: boolean
  disabled: boolean
  draft: () => TemplateDraftPayload
  draftVersion: string
  onTable: (table: AppliedTableCode) => void
}

export type BlockCode = {
  root: JsonSchema | null
  value: JsonObject | null
  loaded: boolean
  ready: boolean
  dirty: boolean
  failure: string | null
  errors: PlacedErrors
  applying: boolean
  setValue: (value: JsonObject) => void
  discard: () => void
  apply: () => Promise<boolean>
}

const NO_ERRORS: PlacedErrors = { at: {}, rest: [] }
export const INVALID_CONTROL = '[data-invalid="true"] :is(input, select, textarea, button[role="switch"], button[role="checkbox"], button)'

export function useBlockCode({ templateId, target, active, disabled, draft, draftVersion, onTable }: BlockCodeOptions): BlockCode {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [value, setValue] = useState<JsonObject | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [errors, setErrors] = useState<PlacedErrors>(NO_ERRORS)
  const [applying, setApplying] = useState(false)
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

  const discard = (): void => {
    if (!loaded) return
    setValue(loaded.value)
    setFailure(null)
    setErrors(NO_ERRORS)
  }

  const apply = async (): Promise<boolean> => {
    if (!target || !loaded || !value || applying || disabled) return false
    setErrors(NO_ERRORS)
    setFailure(null)
    if (JSON.stringify(value) === JSON.stringify(loaded.value)) {
      toast.info("No hay cambios que aplicar")
      return true
    }
    setApplying(true)
    try {
      const result = await applyTemplateBlockCode(templateId, draft(), { table: target.key }, value, loaded.catalog)
      if (result.table?.changed) onTable(result.table)
      setLoaded({ ...loaded, value })
      toast.success(result.table?.changed ? "Cambio aplicado. Guarde la plantilla para conservarlo" : "No hay cambios que aplicar")
      return true
    } catch (reason) {
      if (reason instanceof ApiError && root) {
        const placed = placeErrors(controlPaths(root, value), reason.errors, target.key)
        setErrors(placed)
        setFailure(Object.keys(placed.at).length || placed.rest.length ? "La tabla tiene errores y el borrador no cambió" : reason.message)
      } else {
        setFailure("No se pudieron aplicar los cambios")
      }
      return false
    } finally {
      setApplying(false)
    }
  }

  return { root, value, loaded: loaded !== null, ready: loaded !== null && value !== null && loaded.id === targetId, dirty, failure, errors, applying, setValue, discard, apply }
}
