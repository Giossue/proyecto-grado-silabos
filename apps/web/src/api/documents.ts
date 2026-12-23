import { api, apiBlob, apiFile } from '@/api/client';

export type DocumentArtifact = {
  id: string;
  estado: string;
  requested_at: string;
  completed_at: string | null;
  error: string | null;
  files: { pdf_size: number | null } | null;
};
export type DocumentsPayload = {
  syllabus: { id: string; subject: string; code: string; period: string };
  revision: { id: string; number: number; approved_at: string; approved_by: string };
  artifacts: DocumentArtifact[];
};
export const getDocuments = (revisionId: string) => api<DocumentsPayload>(`/revisions/${revisionId}/documents`);
export const requestDocuments = (revisionId: string, idempotencyKey: string = crypto.randomUUID()) =>
  api<{ message: string; artifact_id: string }>(`/revisions/${revisionId}/documents`, {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
export const downloadDocument = (artifactId: string) => apiBlob(`/exports/${artifactId}/pdf`);

export const downloadSyllabusArchive = async (syllabi: string[]): Promise<{ file: Blob; omitted: number }> => {
  const response = await apiFile('/exports/syllabi', {
    method: 'POST',
    headers: { Accept: 'application/zip, application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ syllabi }),
  });
  return { file: await response.blob(), omitted: Number(response.headers.get('X-Omitted-Syllabi') ?? 0) };
};
