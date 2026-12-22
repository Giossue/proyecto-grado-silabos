import { api, apiBlob } from '@/api/client';

export type SupportDocument = {
  id: string;
  title: string;
  size: number;
  view: 'pendiente' | 'lista' | 'sin_vista';
  uploaded_at: string;
  ai_readable: boolean;
};

const managedPath = (careerId: string | null): string =>
  careerId ? `/admin/careers/${encodeURIComponent(careerId)}/support-documents` : '/coordination/support-documents';

export const getCoordinationSupportDocuments = (careerId: string | null = null) =>
  api<{ data: SupportDocument[] }>(managedPath(careerId));

export const getTeacherSupportDocuments = () =>
  api<{ data: SupportDocument[] }>('/teacher/support-documents');

export const uploadSupportDocument = (title: string, file: File, careerId: string | null = null) => {
  const body = new FormData();
  body.append('title', title);
  body.append('file', file);

  return api<{ message: string; document: SupportDocument }>(managedPath(careerId), { method: 'POST', body });
};

export const updateSupportDocument = (id: string, title: string, file: File | null, careerId: string | null = null) => {
  const body = new FormData();
  body.append('title', title);
  if (file !== null) body.append('file', file);

  return api<{ message: string }>(`${managedPath(careerId)}/${id}`, { method: 'POST', body });
};

export const setSupportDocumentAiReading = (id: string, readable: boolean, careerId: string | null = null) =>
  api<{ message: string }>(`${managedPath(careerId)}/${id}/ai-reading`, { method: 'PATCH', body: JSON.stringify({ ai_readable: readable }) });

export const deleteSupportDocument = (id: string, careerId: string | null = null) =>
  api<{ message: string }>(`${managedPath(careerId)}/${id}`, { method: 'DELETE' });

export const viewSupportDocument = (id: string) => apiBlob(`/support-documents/${id}/view`);

export const downloadSupportDocument = (id: string) => apiBlob(`/support-documents/${id}/download`);
