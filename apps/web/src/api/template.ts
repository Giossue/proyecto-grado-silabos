import type { ResponseCondition } from '@/lib/responseConditions';
import type { SyllabusDetail } from '@/api/syllabi';
import { setTemplateRuntime } from '@/lib/blocks/runtime';
import type { TemplateDefinitionPayload } from '@silabos/shared/lib/blocks/types';
import type { LockDetail } from '@/api/locks';
import type { DocumentLayout, DocumentLayoutOptions, DocumentStyleDraft } from '@/lib/documentLayout';
import { api, apiBlob } from '@/api/client';
import type { EditedVersion } from '@/lib/replaceNotice';
import type { DocumentNode, TemplateVariable } from '@silabos/shared/lib/templateDocument';
import type { FieldResponsible } from '@/types/configuration';
import type { TemplateForm } from '@silabos/shared/schemas/templateForm';
import { setConditionData, setTemplateGoals, type ConditionDatum, type TemplateGoal } from '@/lib/templateGoals';
import { sectionsFromForm } from '@/lib/templateSections';

export type TemplateField = { id: string; key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode; show_if?: ResponseCondition | null; help?: string; texto_inicial?: DocumentNode };
export type TemplateAppearance = { font_family: string; body_font_size: number; title_font_size: number; section_font_size: number; field_font_size: number; text_color: string; accent_color: string; table_header_background: string; table_header_color: string; margin_cm: number; orientation: string; title_bold: boolean; title_italic: boolean; title_alignment: string; section_bold: boolean; section_italic: boolean; section_alignment: string; body_alignment: string };

export type TemplateSectionPayload = { id: string; key: string; title: string; description?: string; orientation: 'portrait' | 'landscape'; ai_reads?: boolean; fields: TemplateField[] };
export type TemplatePayload = { processLock: string | null; processLockDetail?: LockDetail | null; variables?: TemplateVariable[]; goals?: TemplateGoal[]; conditionData?: ConditionDatum[]; presets?: TemplatePreset[]; definition?: TemplateDefinitionPayload; template: null | { id: string; name: string; description: string | null; version?: string; titleBlock: { text: string }; layout?: DocumentLayout; layoutOptions?: DocumentLayoutOptions; sections: TemplateSectionPayload[] }; logos?: { institution: string; faculty: string; institution_size: { width: number; height: number }; faculty_size: { width: number; height: number } } };
export type TemplatePreset = { key: string; field_key: string; label: string; quien_llena: FieldResponsible; teacher_only?: boolean; content: DocumentNode };
type StoredTemplate = Omit<TemplatePayload, 'template'> & { template: null | (Omit<NonNullable<TemplatePayload['template']>, 'sections'> & { formulario: TemplateForm }) };
const withSections = ({ template, ...payload }: StoredTemplate): TemplatePayload => {
    if (template === null) return { ...payload, template };
    const { formulario, ...rest } = template;

    return { ...payload, template: { ...rest, sections: sectionsFromForm(formulario) } };
};
export const getTemplate = () => api<StoredTemplate>('/admin/template').then((stored) => {
    const payload = withSections(stored);
    const goals = new Set((payload.goals ?? []).map((goal) => goal.key));
    setTemplateGoals(payload.goals);
    setConditionData(payload.conditionData);
    setTemplateRuntime(payload.definition, Object.fromEntries((payload.variables ?? []).map((variable) => [variable.key, goals.has(variable.key) ? variable.sample : ''])), Object.fromEntries((payload.variables ?? []).map(({ key, sample }) => [key, sample])));

    return payload;
});
export const createTemplate = () => api<{ message: string; template_id: string }>('/admin/template', { method: 'POST', body: JSON.stringify({}) });
export type TemplateFormParts = { formulario: TemplateForm; variables_sistema: Array<{ clave: string; nombre: string }>; tiene_documento: boolean; preguntas_en_documento?: string[] | null };
export const getTemplateForm = (id: string) => api<TemplateFormParts>(`/admin/template/${id}/form`);
export const saveTemplateForm = (id: string, formulario: TemplateForm, confirmBank = false, edited: EditedVersion = {}) =>
  api<{ message: string; formulario: TemplateForm; version?: string }>(`/admin/template/${id}/form`, { method: 'PUT', body: JSON.stringify({ formulario, ...(confirmBank ? { confirm_option_bank: true } : {}), ...edited }) });
/** El formulario como lo verá el docente (datos de muestra; nada se guarda). */
export const previewTemplateForm = (id: string, formulario: TemplateForm) =>
  api<{ sections: SyllabusDetail['sections'] }>(`/admin/template/${id}/form/preview`, { method: 'POST', body: JSON.stringify({ formulario }) });
export const getTemplateDocument = (id: string) => apiBlob(`/admin/template/${id}/document`);
export const openTemplateEditor = (id: string, formulario: TemplateForm) =>
  api<{ script: string; configuracion: Record<string, unknown> }>(`/admin/template/${id}/document/editor`, { method: 'POST', body: JSON.stringify({ formulario }) });
export const getTemplatePdf = (id: string) => apiBlob(`/admin/template/${id}/document/pdf`);
export type TemplateExampleCase = { clave: string; nombre: string; opciones: Array<{ valor: string; etiqueta: string }>; por_omision: string };
export const getTemplateExampleCases = (id: string) => api<{ casos: TemplateExampleCase[] }>(`/admin/template/${id}/document/example`);
export const getTemplateExamplePdf = (id: string, casos: Record<string, string>) =>
  apiBlob(`/admin/template/${id}/document/example/pdf`, { method: 'POST', headers: { Accept: 'application/octet-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ casos }) });
export type SavedTemplateDocument = { message: string; campos: Array<{ clave: string; origen: string; alias: string }>; avisos: string[]; formulario_cambiado: boolean; version?: string };
export const saveTemplateDocument = (id: string, file: Blob, hoja?: string | null, formulario?: TemplateForm, confirmBank = false, edited: EditedVersion = {}) => {
  const body = new FormData();
  body.append('documento', file, 'documento.docx');
  if (hoja) body.append('hoja', hoja);
  if (formulario) body.append('formulario', JSON.stringify(formulario));
  if (confirmBank) body.append('confirm_option_bank', '1');
  if (edited.version) body.append('version', edited.version);
  if (edited.reemplazar) body.append('reemplazar', '1');
  return api<SavedTemplateDocument>(`/admin/template/${id}/document`, { method: 'PUT', body });
};
export type TemplateDraftPayload = { version: 1; title: string; layout: DocumentLayout; document?: DocumentStyleDraft; teacher_fields: string[]; new_fields?: string[]; sections: Array<{ key: string; title: string; orientation: 'portrait' | 'landscape'; fields: Array<{ key: string; label: string; quien_llena: FieldResponsible; content: DocumentNode; show_if?: ResponseCondition | null; help?: string }> }>; variables?: Record<string, TemplateVariableDraft>; presets?: TemplatePresetDraft[] };
export type TemplateVariableDraft = { etiqueta: string; fuente: string; ejemplo?: string; formato?: string; igual_a?: string };
export type TemplatePresetDraft = { key: string; label: string; field: string };
export type TemplateDraftImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number };
/** `questions`: cuántos sílabos pierden la respuesta de cada pregunta, de más a menos. `options`: opciones con una errata corregida que cambian también en las respuestas. */
export type TemplateDraftImpact = TemplateDraftImpactCounts & { affected: boolean; counted?: boolean; message?: string; questions?: Array<{ name: string; syllabi: number }>; options?: Array<{ before: string; now: string; syllabi: number }>; careers: Array<TemplateDraftImpactCounts & { name: string }> };
