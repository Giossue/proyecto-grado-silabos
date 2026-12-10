"use client"

import type { TemplatePayload, TemplatePreset } from "@/api/template"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { presetCatalog, presetsFromCatalog } from "@/lib/templateData"

type SavedPresets = TemplatePayload["presets"]

export const formPresets = (draft: TemplateDraft, saved: SavedPresets): TemplatePreset[] => presetCatalog(draft.presets ?? presetsFromCatalog(saved), saved ?? [], draft.sections)
