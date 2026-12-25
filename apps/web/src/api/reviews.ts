import type { ProcessAvailability, SyllabusResponsible, SyllabusVisibleStatus } from '@silabos/shared/lib/syllabusVisibleStatus';
import type { PeriodDates } from "@/lib/signingDate";
import { api, apiBlob } from "@/api/client";
import type { ApprovedSyllabi, DocumentPresentation } from "@/api/syllabi";
import type { SignaturePayload, SignatureSummary } from "@/api/signatures";
import type { DocumentField, StoredResponsible } from "@/types/configuration";
import type { PaginationMeta } from "@/types/pagination";
import type { CorrectionComment } from "@silabos/shared/lib/correctionComments";
import type { DocumentNode } from "@silabos/shared/lib/templateDocument";
import type { ReviewStage } from "@silabos/shared/lib/reviewStages";
import type { CorrectionCommentInput } from "@silabos/shared/schemas/syllabus";

export { type ReviewStage } from "@silabos/shared/lib/reviewStages";

export type ReviewQueueItem = {
  id: string;
  revision_id: string;
  revision_number: number;
  subject: string;
  code: string;
  period: string;
  state: string;
  stage?: ReviewStage | null;
  teachers: string[];
  submitted_at: string;
};
export type ReviewsPage = {
  filters: { search: string; malla: string | null };
  syllabi: {
    data: ReviewQueueItem[];
    current_page: number;
    last_page: number;
    per_page: number;
    from: number | null;
    to: number | null;
    total: number;
  };
};
export type PreviousComment = CorrectionComment & { before: DocumentNode | null; after: DocumentNode | null; changed: boolean };
export type SnapshotField = DocumentField & { commentable?: boolean };
export type SnapshotSection = {
  key: string;
  title: string;
  orientation?: 'portrait' | 'landscape';
  fields: SnapshotField[];
};
export type ReviewDetail = {
  syllabus: {
    id: string;
    subject: string;
    code: string;
    period: string;
    /** Inicio y fin del periodo: limitan la fecha de la ventana de firma. */
    period_dates?: PeriodDates | null;
    state: string;
    estado_visible: SyllabusVisibleStatus;
    responsable: SyllabusResponsible;
    pendiente_de_mi: boolean;
    proceso_disponibilidad: ProcessAvailability;
    stage?: ReviewStage | null;
    teachers: string[];
    parallels?: string[];
    /** Jornada del paralelo («Matutina»…). */
    shift?: string | null;
  };
  my_stage?: ReviewStage | null;
  can_decide?: boolean;
  signing_statement?: string | null;
  signatures?: SignatureSummary[];
  presentation: DocumentPresentation;
  revision: {
    id: string;
    number: number;
    submitted_at: string;
    submitted_by: string;
    snapshot: {
      schema_version?: number;
      template_variables?: Record<string, string>;
      sections: SnapshotSection[];
    };
    is_current: boolean;
  };
  history: Array<{
    id: string;
    number: number;
    submitted_at: string;
    submitted_by: string;
    coordination_reviewed_at?: string | null;
    coordination_reviewed_by?: string | null;
    approved_at: string | null;
    approved_by?: string | null;
  }>;
  timeline: ReviewTimelineEvent[];
  correction_request: { justification: string | null; requested_at: string; stage?: "biblioteca" | "coordinacion"; requested_by?: string | null; comments?: CorrectionComment[] } | null;
  previous_comments?: { revision_number: number; commented_by: string; commented_at: string; note: string | null; comments: PreviousComment[] } | null;
  decisions_allowed: boolean;
  /** Periodo académico cerrado: la revisión queda solo para consulta. La pausa la explica la franja. */
  convocation_closed?: boolean;
  /** Por qué no se puede decidir ahora (cerrada o en pausa), o null. */
  decision_block?: string | null;
  /** Un sílabo aprobado se puede devolver a borrador mientras su proceso siga abierto. */
  may_return_to_draft: boolean;
  /** El plazo de entrega ya venció: el docente no puede editar sin una prórroga. */
  deadline_passed?: boolean;
};
export type ReviewTimelineEvent = {
  kind: "enviado" | "biblioteca_verifico" | "coordinacion_aprobo" | "correccion" | "devuelto_biblioteca" | "aprobado" | "docente_firmo";
  at: string;
  revision_id: string;
  revision_number: number;
  by: string | null;
  comment: string | null;
  previous_id: string | null;
};
/** Un paso del historial, sin nombres ni comentarios: lo que ve cualquier rol. */
export type SyllabusEvent = Pick<ReviewTimelineEvent, "kind" | "at" | "revision_number">;
export const getReviews = (
  filters: { search?: string; malla?: string; sort?: string; dir?: string; page?: number } = {},
) => {
  const query = new URLSearchParams();
  if (filters.search) query.set("search", filters.search);
  if (filters.malla) query.set("malla", filters.malla);
  if (filters.sort) query.set("sort", filters.sort);
  if (filters.sort && filters.dir) query.set("dir", filters.dir);
  if (filters.page && filters.page > 1) query.set("page", String(filters.page));
  return api<ReviewsPage>(
    `/coordination/reviews${query.size ? `?${query}` : ""}`,
  );
};
export const getReview = (revisionId: string) =>
  api<ReviewDetail>(`/coordination/reviews/${revisionId}`);
export const getReviewPdf = (revisionId: string) =>
  apiBlob(`/coordination/reviews/${revisionId}/pdf`);
export const requestCorrection = (
  revisionId: string,
  payload: { justification?: string; comments?: CorrectionCommentInput[] },
) =>
  api<{ message: string }>(
    `/coordination/reviews/${revisionId}/request-correction`,
    { method: "POST", body: JSON.stringify(payload) },
  );
/** Aprueba con la fecha de revisión que elige Coordinación para el punto 12 (AAAA-MM-DD). */
export const approveReview = (revisionId: string, signature: SignaturePayload | null, reviewDate: string) =>
  api<{ message: string }>(`/coordination/reviews/${revisionId}/approve`, {
    method: "POST",
    body: JSON.stringify({ signature, fecha_revision: reviewDate }),
  });
export const returnSyllabusToDraft = (syllabusId: string) =>
  api<{ message: string }>(`/coordination/syllabi/${syllabusId}/return-to-draft`, { method: "POST" });

export type CoordinationHistoryItem = {
  id: string;
  revision_id: string;
  period: string;
  subject: string;
  code: string;
  parallels: string[];
  estado_visible: SyllabusVisibleStatus;
  /** Quien envió el sílabo, aunque ya no dicte ese paralelo. */
  author: string | null;
  approved_at: string | null;
};
export type CoordinationHistoryPage = {
  approved?: ApprovedSyllabi;
  filters: { q: string | null; period: string | null };
  periods: Array<{ id: string; code: string; starts_on: string; ends_on: string; syllabi_count: number }>;
  syllabi: PaginationMeta & { data: CoordinationHistoryItem[] };
};
export const getCoordinationHistory = (filters: { q?: string; period?: string; sort?: string; dir?: string; page?: number } = {}) => {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.period && filters.period !== "all") query.set("period", filters.period);
  if (filters.sort) query.set("sort", filters.sort);
  if (filters.sort && filters.dir) query.set("dir", filters.dir);
  if (filters.page && filters.page > 1) query.set("page", String(filters.page));
  return api<CoordinationHistoryPage>(`/coordination/history${query.size ? `?${query}` : ""}`);
};
