"use client"

import dynamic from "next/dynamic"
import { Check, Undo2 } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useId, useState } from "react"
import { ApiError } from "@/api/client"
import { applyTemplateBlockCode, getTemplateBlockCode, getTemplateSchema } from "@/api/template"
import type { AppliedSectionCode, AppliedTableCode, TemplateBlockTarget, TemplateCodeCatalog, TemplateDraftPayload } from "@/api/template"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { readableJson } from "@/lib/readableJson"
import { isObject, partSchema, sameJson, syntaxProblem, type JsonSchema } from "@/lib/templateCode"
import { toast } from "@/lib/toast"

const TemplateCodeEditor = dynamic(() => import("@/components/domain/configuration/TemplateCodeEditor").then((module) => module.TemplateCodeEditor), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />,
})

export type TemplateCodeTarget = { kind: "section" | "table"; key: string; name: string } | { kind: "field"; key: string; name: string; section: string }

type Loaded = { id: string; version: string; text: string; catalog: TemplateCodeCatalog }

type TemplateBlockCodeProps = {
  templateId: string
  targets: TemplateCodeTarget[]
  active: boolean
  disabled: boolean
  draft: () => TemplateDraftPayload
  draftVersion: string
  onSection: (key: string, section: AppliedSectionCode) => void
  onTable: (table: AppliedTableCode) => void
  chosen?: string | null
  onChoose?: (id: string) => void
}

export const templateSchemaQuery = { queryKey: ["template", "schema"] as const, queryFn: getTemplateSchema, staleTime: Infinity }

export const codeTargetId = (target: TemplateCodeTarget): string => `${target.kind}:${target.key}`
const idOf = codeTargetId
const sectionOf = (target: TemplateCodeTarget): string => (target.kind === "field" ? target.section : target.key)
const request = (target: TemplateCodeTarget): TemplateBlockTarget => (target.kind === "table" ? { table: target.key } : { section: sectionOf(target) })
const fieldsOf = (code: unknown): unknown[] => (isObject(code) && Array.isArray(code.campos) ? code.campos : [])
const fieldAt = (code: unknown, key: string): number => fieldsOf(code).findIndex((field) => isObject(field) && field.clave === key)
const codeOf = (target: TemplateCodeTarget, code: unknown): unknown => {
  if (target.kind !== "field") return code
  const index = fieldAt(code, target.key)
  if (index < 0) throw new Error("missing field")
  return fieldsOf(code)[index]
}
const schemaOf = (full: JsonSchema, target: TemplateCodeTarget): JsonSchema =>
  target.kind === "field" ? { ...partSchema(full, "section"), $ref: "#/$defs/field" } : partSchema(full, target.kind)
const problemsOf = (reason: unknown): string[] =>
  reason instanceof ApiError
    ? Object.entries(reason.errors).flatMap(([path, messages]) => messages.map((message) => `${path}: ${message}`))
    : []

export function TemplateBlockCode({ templateId, targets, active, disabled, draft, draftVersion, onSection, onTable, chosen: shared, onChoose }: TemplateBlockCodeProps) {
  const [own, setOwn] = useState<string | null>(null)
  const chosen = onChoose ? shared ?? null : own
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [text, setText] = useState("")
  const [failure, setFailure] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [applying, setApplying] = useState(false)
  const errorsId = useId()
  const target = targets.find((item) => idOf(item) === chosen) ?? targets[0] ?? null
  const targetId = target ? idOf(target) : null
  const schemaQuery = useQuery({ ...templateSchemaQuery, enabled: active })
  const schema = schemaQuery.data && target ? schemaOf(schemaQuery.data as JsonSchema, target) : null
  const dirty = loaded !== null && loaded.id === targetId && text !== loaded.text
  const stale = loaded === null || loaded.id !== targetId || (loaded.version !== draftVersion && !dirty)

  useEffect(() => {
    if (!active || !target || !stale) return
    let current = true
    const id = idOf(target)
    getTemplateBlockCode(templateId, draft(), request(target))
      .then((result) => {
        if (!current) return
        const written = readableJson(codeOf(target, result.code))
        setLoaded({ id, version: draftVersion, text: written, catalog: result.catalog })
        setText(written)
        setFailure(null)
        setProblems([])
      })
      .catch((reason: unknown) => {
        if (!current) return
        setLoaded({ id, version: draftVersion, text: "", catalog: { colores: {}, estilos: {} } })
        setText("")
        setProblems(problemsOf(reason))
        setFailure(reason instanceof ApiError ? "No se pudo mostrar el código: corrija primero el borrador" : "No se pudo mostrar el código")
      })
    return () => {
      current = false
    }
  }, [active, targetId, stale, templateId, draftVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (value: string): void => {
    if (onChoose) onChoose(value)
    else setOwn(value)
    setFailure(null)
    setProblems([])
  }

  const discard = (): void => {
    if (!loaded) return
    setText(loaded.text)
    setFailure(null)
    setProblems([])
  }

  const sourceOf = async (target: TemplateCodeTarget, code: unknown, catalog: TemplateCodeCatalog): Promise<{ code: unknown; catalog: TemplateCodeCatalog }> => {
    if (target.kind !== "field") return { code, catalog }
    const section = await getTemplateBlockCode(templateId, draft(), request(target))
    const index = fieldAt(section.code, target.key)
    if (index < 0 || !isObject(section.code)) throw new Error("missing field")
    return { code: { ...section.code, campos: fieldsOf(section.code).map((field, at) => (at === index ? code : field)) }, catalog: section.catalog }
  }

  const apply = async (): Promise<void> => {
    if (!target || !loaded || applying || disabled) return
    setProblems([])
    const syntax = syntaxProblem(text)
    if (syntax) {
      setFailure(syntax.message)
      return
    }
    if (sameJson(text, loaded.text)) {
      setFailure(null)
      toast.info("No hay cambios que aplicar")
      return
    }
    setFailure(null)
    setApplying(true)
    try {
      const { code, catalog } = await sourceOf(target, JSON.parse(text), loaded.catalog)
      const result = await applyTemplateBlockCode(templateId, draft(), request(target), code, catalog)
      if (result.section?.changed) onSection(sectionOf(target), result.section)
      if (result.table?.changed) onTable(result.table)
      setLoaded({ ...loaded, text })
      toast.success(result.section?.changed || result.table?.changed ? "Cambio aplicado. Guarde la plantilla para conservarlo" : "No hay cambios que aplicar")
    } catch (reason) {
      const found = problemsOf(reason)
      setProblems(found)
      setFailure(found.length ? "El bloque tiene errores y el borrador no cambió" : reason instanceof ApiError ? reason.message : "No se pudo aplicar el código")
    } finally {
      setApplying(false)
    }
  }

  if (!target) return null

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2" data-block-code={targetId}>
      <div className="flex flex-wrap items-center gap-2">
        {targets.length > 1 ? (
          <NativeSelect aria-label="Bloque del código" value={targetId ?? ""} onChange={(event) => choose(event.target.value)} data-code-target>
            {targets.map((item) => (
              <NativeSelectOption key={idOf(item)} value={idOf(item)}>{item.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <span className="text-sm font-medium" data-code-target>{target.name}</span>
        )}
        <span className="text-sm text-muted-foreground">Cambie el JSON y pulse «Aplicar». Se guarda con «Guardar».</span>
        <span className="flex-1" />
        <Button type="button" variant="outline" size="sm" disabled={!loaded || applying} onClick={discard} data-code-discard>
          <Undo2 data-icon="inline-start" aria-hidden="true" />
          Descartar
        </Button>
        <Button type="button" size="sm" disabled={!loaded || applying || disabled} onClick={() => void apply()} data-code-apply>
          {applying ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
          Aplicar
        </Button>
      </div>
      <div className="h-[min(24rem,50vh)] min-h-48">
        {loaded && loaded.id === targetId ? (
          <TemplateCodeEditor
            value={text}
            onChange={setText}
            schema={schema}
            label={`Código de ${target.name}`}
            readOnly={disabled}
            describedBy={failure ? errorsId : undefined}
            className="h-full"
          />
        ) : (
          <Skeleton className="h-full w-full" data-code-loading />
        )}
      </div>
      {failure ? (
        <Alert variant="destructive" role="alert" id={errorsId} data-code-errors>
          <AlertDescription>
            {failure}
            {problems.length ? (
              <ul className="mt-1 list-disc pl-5 font-mono text-sm">
                {problems.map((problem) => <li key={problem}>{problem}</li>)}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}
