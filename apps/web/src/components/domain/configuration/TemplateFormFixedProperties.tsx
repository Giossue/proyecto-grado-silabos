"use client"

import { useState } from "react"
import type { TemplatePayload } from "@/api/template"
import { TemplateFormTableSimple } from "@/components/domain/configuration/TemplateFormTableSimple"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { templateRuntime } from "@/lib/blocks/runtime"

type TemplateFormFixedPropertiesProps = {
  draft: TemplateDraft
  kinds: string[]
  name: string
  selected: boolean
  variables?: TemplatePayload["variables"]
}


export const tableName = (kind: string): string | null => templateRuntime().definition?.blocks[kind]?.label?.trim() || null

export function TemplateFormFixedProperties({ draft, kinds, name, selected, variables }: TemplateFormFixedPropertiesProps) {
  const [opened, setOpened] = useState(selected)

  if (selected && !opened) setOpened(true)

  return (
    <div className="flex min-w-0 flex-col gap-3" data-card-properties>
      {opened ? kinds.map((kind) => <TemplateFormTableSimple key={kind} draft={draft} kind={kind} name={tableName(kind) ?? (name || kind)} active={selected} variables={variables} />) : null}
    </div>
  )
}
