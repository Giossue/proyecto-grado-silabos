import type { ProcessAvailability, SyllabusResponsible, SyllabusVisibleStatus } from '@silabos/shared/lib/syllabusVisibleStatus';
import type { PeriodDates } from "@/lib/signingDate";
import { api, apiBlob } from '@/api/client';
import type { ReviewDetail, SnapshotSection, SyllabusEvent } from '@/api/reviews';
import type { SignaturePayload, SignatureSummary } from '@/api/signatures';
import type { ApprovedSyllabi } from '@/api/syllabi';
import type { PaginationMeta } from '@/types/pagination';
import type { LibraryReviewOutcome, LibraryReviewState } from '@silabos/shared/lib/libraryStates';
import type { ReviewStage } from '@silabos/shared/lib/reviewStages';

export type { LibraryReviewOutcome, LibraryReviewState };

export type LibraryReviewItem = {
  revision_id: string;
  syllabus_id: string;
  subject: string;
  code: string;
  faculty?: string | null;
  career: string;
  period: string;
  /** Inicio y fin del periodo: limitan la fecha de la ventana de firma. */
  period_dates?: PeriodDates | null;
  parallels: string[];
  teachers: string[];
  revision_number: number;
  sent_at: string;
  sent_by: string;
  signed_by?: string | null;
  responsible?: string | null;
  state: LibraryReviewState;
  outcome: LibraryReviewOutcome | null;
  /** Estado del sílabo, el mismo que ven docente y coordinación. */
  syllabus_state: string;
  estado_visible: SyllabusVisibleStatus;
  review_stage?: ReviewStage | null;
};

export type LibraryComment = {
  comment: string;
  commented_at: string;
  commented_by: string;
  revision_number: number;
};

export type LibraryReviewDetail = LibraryReviewItem & {
  timeline?: SyllabusEvent[];
  assigned_to_other?: boolean;
  /** Hay un envío más reciente del docente: esta revisión queda solo para consulta. */
  newer_submission?: boolean;
  can_comment: boolean;
  can_verify: boolean;
  /** Por qué no se puede decidir ahora (cerrada o en pausa), o null. */
  decision_block?: string | null;
  signing_statement?: string | null;
  signatures?: SignatureSummary[];
  responsable: SyllabusResponsible;
  pendiente_de_mi: boolean;
  proceso_disponibilidad: ProcessAvailability;
  verified_at: string | null;
  verified_by: string | null;
  /** El sílabo quedó aprobado y ya hay PDF. */
  approved_at?: string | null;
  /** El sílabo completo y firmado; solo cuando ya está aprobado. */
  approved_document?: { revision_id: string; approved_at: string; sections: SnapshotSection[]; template_variables: Record<string, string> } | null;
  presentation: ReviewDetail['presentation'];
  template_variables: Record<string, string>;
  sections: SnapshotSection[];
  comments: LibraryComment[];
  comment_reasons: Array<{ code: string; label: string }>;
};

export type LibraryReviewsPage = {
  approved?: ApprovedSyllabi;
  filters: { state: string | null; q: string | null; faculty?: string | null };
  faculties?: Array<{ id: string; name: string }>;
  reviews: PaginationMeta & { data: LibraryReviewItem[] };
};

export const getLibraryReviews = (filters: { state?: string; q?: string; faculty?: string; sort?: string; dir?: string; page?: number } = {}) => {
  const query = new URLSearchParams();
  if (filters.state && filters.state !== 'all') query.set('state', filters.state);
  if (filters.faculty && filters.faculty !== 'all') query.set('faculty', filters.faculty);
  if (filters.q) query.set('q', filters.q);
  if (filters.sort) query.set('sort', filters.sort);
  if (filters.sort && filters.dir) query.set('dir', filters.dir);
  if (filters.page && filters.page > 1) query.set('page', String(filters.page));
  return api<LibraryReviewsPage>(`/library/reviews${query.size ? `?${query}` : ''}`);
};

export type LibraryHistoryPage = LibraryReviewsPage & {
  periods: Array<{ id: string; code: string; starts_on: string; ends_on: string; syllabi_count: number; careers_count: number }>;
  /** Las carreras del período pedido; sin período, ninguna. */
  careers: Array<{ id: string; name: string; faculty: string | null; syllabi_count: number }>;
};

export const getLibraryHistory = (filters: { q?: string; career?: string; period?: string; mine?: boolean; sort?: string; dir?: string; page?: number } = {}) => {
  const query = new URLSearchParams();
  if (filters.q) query.set('q', filters.q);
  if (filters.career) query.set('career', filters.career);
  if (filters.period && filters.period !== 'all') query.set('period', filters.period);
  if (filters.mine) query.set('mine', '1');
  if (filters.sort) query.set('sort', filters.sort);
  if (filters.sort && filters.dir) query.set('dir', filters.dir);
  if (filters.page && filters.page > 1) query.set('page', String(filters.page));
  return api<LibraryHistoryPage>(`/library/history${query.size ? `?${query}` : ''}`);
};

export const getLibraryReview = (revisionId: string) =>
  api<{ review: LibraryReviewDetail }>(`/library/reviews/${revisionId}`);

export const commentLibraryReview = (revisionId: string, payload: { reasons: string[]; other?: string }) =>
  api<{ message: string }>(`/library/reviews/${revisionId}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const verifyLibraryReview = (revisionId: string, signature: SignaturePayload | null, verifiedOn: string) =>
  api<{ message: string }>(`/library/reviews/${revisionId}/verify`, {
    method: 'POST',
    body: JSON.stringify({ signature, fecha_verificacion: verifiedOn }),
  });

/** El PDF de la revisión tal como saldrá, o el guardado si ya se aprobó. */
export const getLibraryReviewPdf = (revisionId: string) => apiBlob(`/library/reviews/${revisionId}/pdf`);
