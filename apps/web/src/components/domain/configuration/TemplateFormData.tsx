"use client"

import type { TemplatePayload, TemplatePreset } from "@/api/template"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { presetCatalog, presetsFromCatalog, variableCatalog } from "@/lib/templateData"

type SavedVariables = TemplatePayload["variables"]
type SavedPresets = TemplatePayload["presets"]

export const formVariables = (draft: TemplateDraft, saved: SavedVariables): SavedVariables => (draft.variables ? variableCatalog(draft.variables, saved) : saved)
export const formPresets = (draft: TemplateDraft, saved: SavedPresets): TemplatePreset[] => presetCatalog(draft.presets ?? presetsFromCatalog(saved), saved ?? [], draft.sections)
