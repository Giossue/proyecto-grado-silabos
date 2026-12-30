import { api, apiBlob } from '@/api/client';

export type SupportDocumentStage = 'en_cola' | 'leyendo' | 'sin_lectura' | 'listo';

export type SupportDocument = { id: string; title: string; size: number; uploaded_at: string };

export type StoredSupportDocument = SupportDocument & { file_name: string; stage: SupportDocumentStage };

export type SupportDocumentTypeInput = { name: string; hint: string | null; institutional: boolean };

export type SupportDocumentEntry = SupportDocumentTypeInput & { id: string; document: StoredSupportDocument | null };

export type CareerSupportDocuments = { data: SupportDocumentEntry[]; career: string };

export type SupportDocumentType = SupportDocumentEntry & { careers: number; files: number };

export type SupportDocumentTypes = { data: SupportDocumentType[]; careers: number };

const TYPES = '/admin/support-document-types';

const careerPath = (careerId: string | null): string =>
  careerId ? `/admin/careers/${encodeURIComponent(careerId)}/support-documents` : '/coordination/support-documents';

export const careerFilePath = (careerId: string | null, shownCareer: string, typeId: string): string =>
  `${careerPath(careerId)}/${typeId}${careerId ? '' : `?career=${encodeURIComponent(shownCareer)}`}`;

export const institutionalFilePath = (typeId: string): string => `${TYPES}/${typeId}/document`;

export const getCoordinationSupportDocuments = (careerId: string | null = null) =>
  api<CareerSupportDocuments>(careerPath(careerId));

export const getTeacherSupportDocuments = () =>
  api<{ data: SupportDocument[] }>('/teacher/support-documents');

export const uploadSupportDocument = (filePath: string, file: File) => {
  const body = new FormData();
  body.append('file', file);

  return api<{ message: string; document: StoredSupportDocument }>(filePath, { method: 'POST', body });
};

export const deleteSupportDocument = (filePath: string) => api<{ message: string }>(filePath, { method: 'DELETE' });

export const processSupportDocument = (id: string) =>
  api<{ message: string; stage: SupportDocumentStage }>(`/support-documents/${id}/process`, { method: 'POST' });

export const getSupportDocumentTypes = () => api<SupportDocumentTypes>(TYPES);

export const createSupportDocumentType = (input: SupportDocumentTypeInput) =>
  api<{ message: string; type: { id: string } }>(TYPES, { method: 'POST', body: JSON.stringify(input) });

export const updateSupportDocumentType = (id: string, input: SupportDocumentTypeInput) =>
  api<{ message: string }>(`${TYPES}/${id}`, { method: 'PUT', body: JSON.stringify(input) });

export const deleteSupportDocumentType = (id: string) => api<{ message: string }>(`${TYPES}/${id}`, { method: 'DELETE' });

export const viewSupportDocument = (id: string) => apiBlob(`/support-documents/${id}/view`);

export const downloadSupportDocument = (id: string) => apiBlob(`/support-documents/${id}/download`);
