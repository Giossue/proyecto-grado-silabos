import type { ResponseCondition } from '@/lib/responseConditions';
import type { SyllabusDetail } from '@/api/syllabi';
import { setTemplateRuntime } from '@/lib/blocks/runtime';
import type { BlockDefinition, TemplateDefinitionPayload } from '@silabos/shared/lib/blocks/types';
import type { LockDetail } from '@/api/locks';
import type { DocumentLayout, DocumentLayoutOptions, DocumentStyleDraft } from '@/lib/documentLayout';
import { api, apiBlob } from '@/api/client';
import type { DocumentNode, TemplateVariable } from '@silabos/shared/lib/templateDocument';
import type { FieldResponsible } from '@/types/configuration';
import type { FixedQuestion, FixedTable } from '@silabos/shared/schemas/template';
import type { TemplateForm } from '@silabos/shared/schemas/templateForm';
import { SUM_GOALS } from '@silabos/shared/lib/responseTable';

export type TemplateField = { id: string; key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode; show_if?: ResponseCondition | null; label_in_document?: false; help?: string };
export type TemplateAppearance = { font_family: string; body_font_size: number; title_font_size: number; section_font_size: number; field_font_size: number; text_color: string; accent_color: string; table_header_background: string; table_header_color: string; margin_cm: number; orientation: string; title_bold: boolean; title_italic: boolean; title_alignment: string; section_bold: boolean; section_italic: boolean; section_alignment: string; body_alignment: string };

export type TemplateSectionPayload = { id: string; key: string; title: string; orientation: 'portrait' | 'landscape'; fields: TemplateField[] };
export type RepeatableTableCellType = 'text' | 'choice' | 'number';
export type RepeatableTableColumn = { key?: string; title: string; type: RepeatableTableCellType; max_length?: number; multiline?: boolean; options?: Array<{ value?: string; label: string }>; maximum?: number; decimals?: number; width: number | null; required: boolean; catalog?: string; option_columns?: boolean; heading?: string; display?: 'marca' | 'círculo' };
export type RepeatableTableEntry = { max_length: number; multiline: boolean; help: string | null };
export type RepeatableTableHeader = { background: string | null; color: string | null; size: number | null; bold: boolean | null; sub_size?: number | null };
export type RepeatableTableDesign = { kind: string; label: string; list: string; item: string; min: number; max: number; initial: number; band: string | null; header?: RepeatableTableHeader | null; shape?: 'rows' | 'entries' | 'fixed'; entry?: RepeatableTableEntry; same_count_as?: string | null; tables?: FixedTable[]; group?: string; questions?: FixedQuestion[]; columns: RepeatableTableColumn[]; extras?: Record<string, unknown> };
export type BlockDesignState = { design: RepeatableTableDesign | null; reason: string | null };
export type DesignedTable = { kind: string; definition: BlockDefinition; design: RepeatableTableDesign; initial: Record<string, unknown> };
export type TemplatePayload = { processLock: string | null; blockDesigns?: Record<string, BlockDesignState>; processLockDetail?: LockDetail | null; templateChangedDuringPause?: boolean; variables?: TemplateVariable[]; presets?: TemplatePreset[]; definition?: TemplateDefinitionPayload; template: null | { id: string; name: string; description: string | null; titleBlock: { text: string }; layout?: DocumentLayout; layoutOptions?: DocumentLayoutOptions; sections: TemplateSectionPayload[] }; logos?: { institution: string; faculty: string; institution_size: { width: number; height: number }; faculty_size: { width: number; height: number } } };
export type TemplatePreset = { key: string; field_key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode };
/** El formulario que verá el docente con la plantilla guardada (datos de muestra; nada se guarda). */
export const getTemplateTeacherPreview = (templateId: string) =>
    api<{ sections: SyllabusDetail['sections'] }>(`/admin/template/${templateId}/teacher-preview`);

export const getTemplate = () => api<TemplatePayload>('/admin/template').then((payload) => {
    setTemplateRuntime(payload.definition, Object.fromEntries((payload.variables ?? []).map((variable) => [variable.key, Object.hasOwn(SUM_GOALS, variable.key) ? variable.sample : ''])));

    return payload;
});
export const createTemplate = () => api<{ message: string; template_id: string }>('/admin/template', { method: 'POST', body: JSON.stringify({}) });
export const getTemplateJson = (id: string) => api<unknown>(`/admin/template/${id}/json`);
export const importTemplateJson = (id: string, body: unknown) => api<{ message: string }>(`/admin/template/${id}/json`, { method: 'PUT', body: JSON.stringify(body) });
export type TemplateFormParts = { formulario: TemplateForm; variables_sistema: Array<{ clave: string; nombre: string }>; tiene_documento: boolean };
export const getTemplateForm = (id: string) => api<TemplateFormParts>(`/admin/template/${id}/form`);
export const saveTemplateForm = (id: string, formulario: TemplateForm) =>
  api<{ message: string; formulario: TemplateForm }>(`/admin/template/${id}/form`, { method: 'PUT', body: JSON.stringify({ formulario }) });
export const getTemplateDocument = (id: string) => apiBlob(`/admin/template/${id}/document`);
export const getTemplateEditor = (id: string) => api<{ script: string; configuracion: Record<string, unknown> }>(`/admin/template/${id}/document/editor`);
export const getTemplatePdf = (id: string) => apiBlob(`/admin/template/${id}/document/pdf`);
export const previewTemplateDocument = (id: string, file: Blob) => {
  const body = new FormData();
  body.append('documento', file, 'documento.docx');
  return apiBlob(`/admin/template/${id}/document/pdf`, { method: 'POST', body });
};
export const saveTemplateDocument = (id: string, file: Blob) => {
  const body = new FormData();
  body.append('documento', file, 'documento.docx');
  return api<{ message: string; campos: Array<{ clave: string; origen: string; alias: string }> }>(`/admin/template/${id}/document`, { method: 'PUT', body });
};
export type TemplateAiPermission = { id: string; key: string; readable: boolean; blocked_reason: string | null };
export const getTemplateAiPermissions = (id: string) => api<{ fields: TemplateAiPermission[] }>(`/admin/template/${id}/ai-permissions`);
export const setTemplateAiPermission = (id: string, fieldId: string, readable: boolean) =>
  api<{ message: string; field: TemplateAiPermission }>(`/admin/template/${id}/ai-permissions/${fieldId}`, { method: 'PUT', body: JSON.stringify({ readable }) });
export const clearTemplate = (id: string) => api<{ message: string }>(`/admin/template/${id}/structure`, { method: 'DELETE' });
export const formatTemplate = (id: string) => api<{ message: string }>(`/admin/template/${id}/format`, { method: 'POST', body: JSON.stringify({}) });

export type TemplateDraftPayload = { version: 1; title: string; layout: DocumentLayout; document?: DocumentStyleDraft; teacher_fields: string[]; new_fields?: string[]; sections: Array<{ key: string; title: string; orientation: 'portrait' | 'landscape'; fields: Array<{ key: string; label: string; quien_llena: FieldResponsible; content: DocumentNode; show_if?: ResponseCondition | null; label_in_document?: false; help?: string }> }>; block_changes?: Record<string, BlockDefinition>; block_code?: Record<string, BlockDefinition>; variables?: Record<string, TemplateVariableDraft>; presets?: TemplatePresetDraft[] };
export type TemplateVariableDraft = { etiqueta: string; fuente: string; ejemplo?: string; formato?: string; igual_a?: string };
export type TemplatePresetDraft = { key: string; label: string; field: string };
export type TemplateBlockTarget = { section: string } | { table: string };
export type TemplateCodeCatalog = { colores: Record<string, unknown> | unknown[]; estilos: Record<string, unknown> | unknown[] };
export type TemplateBlockCode = { code: unknown; catalog: TemplateCodeCatalog };
export type AppliedSectionCode = { key: string; title: string; orientation: 'portrait' | 'landscape'; fields: Array<{ key: string; label: string; quien_llena: FieldResponsible; content: DocumentNode; show_if?: ResponseCondition; label_in_document?: false; help?: string }>; changed: boolean };
export type AppliedTableCode = { kind: string; definition: BlockDefinition; fields: Record<string, DocumentNode> | unknown[]; changed: boolean };
export type AppliedBlockCode = { section?: AppliedSectionCode; table?: AppliedTableCode };
export const getTemplateBlockCode = (templateId: string, draft: TemplateDraftPayload, target: TemplateBlockTarget) =>
    api<TemplateBlockCode>(`/admin/template/${templateId}/draft/block`, { method: 'POST', body: JSON.stringify({ block_draft: draft, ...target }) });
export const applyTemplateBlockCode = (templateId: string, draft: TemplateDraftPayload, target: TemplateBlockTarget, code: unknown, catalog: TemplateCodeCatalog) =>
    api<AppliedBlockCode>(`/admin/template/${templateId}/draft/block`, { method: 'POST', body: JSON.stringify({ block_draft: draft, ...target, block_source: code, block_catalog: catalog }) });
export const getTemplateSchema = async (): Promise<Record<string, unknown>> => {
    const response = await fetch('/plantilla.schema.json', { headers: { accept: 'application/schema+json, application/json' } });
    if (!response.ok) throw new Error('No se pudo leer el esquema de la plantilla');
    return (await response.json()) as Record<string, unknown>;
};
export const designRepeatableTable = (templateId: string, body: RepeatableTableDesign & { new?: boolean }) =>
    api<DesignedTable>(`/admin/template/${templateId}/blocks/design`, { method: 'POST', body: JSON.stringify(body) });
export type TemplateDraftImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number };
export type TemplateDraftImpact = TemplateDraftImpactCounts & { affected: boolean; counted?: boolean; message?: string; careers: Array<TemplateDraftImpactCounts & { name: string }> };
export type TemplateDraftProblem = { path: string; message: string; blocking: boolean };
export type TemplateDraftCheck = { problems: TemplateDraftProblem[] };
export const previewTemplateDraft = (templateId: string, body: TemplateDraftPayload) =>
    api<{ sections: SyllabusDetail['sections']; sheets: TemplateSectionPayload[] }>(`/admin/template/${templateId}/draft/preview`, { method: 'POST', body: JSON.stringify(body) });
export const getTemplateDraftImpact = (templateId: string, body: TemplateDraftPayload | Record<string, unknown>) =>
    api<TemplateDraftImpact>(`/admin/template/${templateId}/draft/impact`, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
export const checkTemplateDraft = (templateId: string, body: TemplateDraftPayload) =>
    api<TemplateDraftCheck>(`/admin/template/${templateId}/draft/check`, { method: 'POST', body: JSON.stringify(body) });
