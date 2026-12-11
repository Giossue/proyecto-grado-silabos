import type { ResponseCondition } from '@/lib/responseConditions';
import type { SyllabusDetail } from '@/api/syllabi';
import { setTemplateRuntime } from '@/lib/blocks/runtime';
import type { TemplateDefinitionPayload } from '@silabos/shared/lib/blocks/types';
import type { LockDetail } from '@/api/locks';
import type { DocumentLayout, DocumentLayoutOptions, DocumentStyleDraft } from '@/lib/documentLayout';
import { api, apiBlob } from '@/api/client';
import type { DocumentNode, TemplateVariable } from '@silabos/shared/lib/templateDocument';
import type { FieldResponsible } from '@/types/configuration';
import type { SystemRule, TemplateForm } from '@silabos/shared/schemas/templateForm';
import { SUM_GOALS } from '@silabos/shared/lib/responseTable';
import { sectionsFromForm } from '@/lib/templateSections';

export type TemplateField = { id: string; key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode; show_if?: ResponseCondition | null; label_in_document?: false; help?: string; texto_inicial?: DocumentNode; segun?: SystemRule };
export type TemplateAppearance = { font_family: string; body_font_size: number; title_font_size: number; section_font_size: number; field_font_size: number; text_color: string; accent_color: string; table_header_background: string; table_header_color: string; margin_cm: number; orientation: string; title_bold: boolean; title_italic: boolean; title_alignment: string; section_bold: boolean; section_italic: boolean; section_alignment: string; body_alignment: string };

export type TemplateSectionPayload = { id: string; key: string; title: string; orientation: 'portrait' | 'landscape'; fields: TemplateField[] };
export type TemplatePayload = { processLock: string | null; processLockDetail?: LockDetail | null; templateChangedDuringPause?: boolean; variables?: TemplateVariable[]; presets?: TemplatePreset[]; definition?: TemplateDefinitionPayload; template: null | { id: string; name: string; description: string | null; titleBlock: { text: string }; layout?: DocumentLayout; layoutOptions?: DocumentLayoutOptions; sections: TemplateSectionPayload[] }; logos?: { institution: string; faculty: string; institution_size: { width: number; height: number }; faculty_size: { width: number; height: number } } };
export type TemplatePreset = { key: string; field_key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode };
type StoredTemplate = Omit<TemplatePayload, 'template'> & { template: null | (Omit<NonNullable<TemplatePayload['template']>, 'sections'> & { formulario: TemplateForm }) };
const withSections = ({ template, ...payload }: StoredTemplate): TemplatePayload => {
    if (template === null) return { ...payload, template };
    const { formulario, ...rest } = template;

    return { ...payload, template: { ...rest, sections: sectionsFromForm(formulario) } };
};
export const getTemplate = () => api<StoredTemplate>('/admin/template').then((stored) => {
    const payload = withSections(stored);
    setTemplateRuntime(payload.definition, Object.fromEntries((payload.variables ?? []).map((variable) => [variable.key, Object.hasOwn(SUM_GOALS, variable.key) ? variable.sample : ''])));

    return payload;
});
export const createTemplate = () => api<{ message: string; template_id: string }>('/admin/template', { method: 'POST', body: JSON.stringify({}) });
export type TemplateFormParts = { formulario: TemplateForm; variables_sistema: Array<{ clave: string; nombre: string }>; tiene_documento: boolean };
export const getTemplateForm = (id: string) => api<TemplateFormParts>(`/admin/template/${id}/form`);
export const saveTemplateForm = (id: string, formulario: TemplateForm) =>
  api<{ message: string; formulario: TemplateForm }>(`/admin/template/${id}/form`, { method: 'PUT', body: JSON.stringify({ formulario }) });
/** El formulario como lo verá el docente (datos de muestra; nada se guarda). */
export const previewTemplateForm = (id: string, formulario: TemplateForm) =>
  api<{ sections: SyllabusDetail['sections'] }>(`/admin/template/${id}/form/preview`, { method: 'POST', body: JSON.stringify({ formulario }) });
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

export type TemplateDraftPayload = { version: 1; title: string; layout: DocumentLayout; document?: DocumentStyleDraft; teacher_fields: string[]; new_fields?: string[]; sections: Array<{ key: string; title: string; orientation: 'portrait' | 'landscape'; fields: Array<{ key: string; label: string; quien_llena: FieldResponsible; content: DocumentNode; show_if?: ResponseCondition | null; label_in_document?: false; help?: string }> }>; variables?: Record<string, TemplateVariableDraft>; presets?: TemplatePresetDraft[] };
export type TemplateVariableDraft = { etiqueta: string; fuente: string; ejemplo?: string; formato?: string; igual_a?: string };
export type TemplatePresetDraft = { key: string; label: string; field: string };
export type TemplateDraftImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number };
export type TemplateDraftImpact = TemplateDraftImpactCounts & { affected: boolean; counted?: boolean; message?: string; careers: Array<TemplateDraftImpactCounts & { name: string }> };
export const getTemplateFormImpact = (id: string, formulario: TemplateForm) =>
  api<TemplateDraftImpact>(`/admin/template/${id}/form/impact`, { method: 'POST', body: JSON.stringify({ formulario }), signal: AbortSignal.timeout(30000) });
