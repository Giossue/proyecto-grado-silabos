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
  description: string
  selected: boolean
  variables?: TemplatePayload["variables"]
}

const OPEN_HINT = "Pulse la tarjeta para cambiar sus datos."

export const tableName = (kind: string): string | null => templateRuntime().definition?.blocks[kind]?.label?.trim() || null

export function TemplateFormFixedProperties({ draft, kinds, name, description, selected, variables }: TemplateFormFixedPropertiesProps) {
  const [opened, setOpened] = useState(selected)

  if (selected && !opened) setOpened(true)

  return (
    <div className="flex min-w-0 flex-col gap-3" data-card-properties>
      <p className="text-sm text-muted-foreground" data-card-description>{opened ? description : `${description} ${OPEN_HINT}`}</p>
      {opened ? kinds.map((kind) => <TemplateFormTableSimple key={kind} draft={draft} kind={kind} name={tableName(kind) ?? (name || kind)} active={selected} variables={variables} />) : null}
    </div>
  )
}
