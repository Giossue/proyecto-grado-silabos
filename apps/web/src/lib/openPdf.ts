import { ApiError } from '@/api/client';
import { downloadDocument, getDocuments } from '@/api/documents';

export const openPdfWindow = (): Window | null => {
  const width = Math.min(1100, Math.round(window.screen.availWidth * 0.8));
  const height = Math.min(900, Math.round(window.screen.availHeight * 0.85));
  const left = Math.round((window.screen.availWidth - width) / 2);
  const top = Math.round((window.screen.availHeight - height) / 2);

  const tab = window.open('', 'silabos-pdf', `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  tab?.focus();

  return tab;
};

export const PDF_VIEWER_PAGE = '/visor-pdf';

export const pdfViewerAddress = (url: string): string => `${PDF_VIEWER_PAGE}?archivo=${encodeURIComponent(url)}`;

export const showInPdfWindow = (tab: Window | null, url: string): void => {
  if (tab) {
    tab.location.href = url;
    tab.focus();
  } else window.location.assign(url);
};

const latestRevisionPdf = async (revisionId: string): Promise<string | null> => {
  const { artifacts } = await getDocuments(revisionId);
  const latest = [...artifacts]
    .filter((artifact) => artifact.estado === 'completado' && artifact.files !== null)
    .sort((left, right) => new Date(right.requested_at).getTime() - new Date(left.requested_at).getTime())[0];
  return latest?.id ?? null;
};

/** Abre en una ventana el PDF que da `load`. Devuelve el mensaje de error, o `null` si salió bien. */
export const openPdfFrom = async (load: () => Promise<Blob>): Promise<string | null> => {
  const tab = openPdfWindow();
  try {
    const url = URL.createObjectURL(await load());
    showInPdfWindow(tab, pdfViewerAddress(url));
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);

    return null;
  } catch (reason) {
    tab?.close();

    return reason instanceof ApiError ? reason.message : 'No se pudo abrir el PDF';
  }
};

export const approvedRevisionPdf = async (revisionId: string): Promise<Blob> => {
  const artifactId = await latestRevisionPdf(revisionId);
  if (artifactId === null) throw new ApiError('El PDF aún no está listo', 404);
  return downloadDocument(artifactId);
};

export const openRevisionPdf = async (revisionId: string): Promise<string | null> => {
  const tab = openPdfWindow();
  try {
    const artifactId = await latestRevisionPdf(revisionId);
    if (artifactId === null) {
      tab?.close();
      return 'El PDF aún no está listo';
    }
    const url = URL.createObjectURL(await downloadDocument(artifactId));
    showInPdfWindow(tab, pdfViewerAddress(url));
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);

    return null;
  } catch (reason) {
    tab?.close();

    return reason instanceof ApiError ? reason.message : 'No se pudo abrir el PDF';
  }
};
