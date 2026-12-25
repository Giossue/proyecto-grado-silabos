import type { ProcessAvailability, SyllabusResponsible, SyllabusVisibleStatus } from '@silabos/shared/lib/syllabusVisibleStatus';
import type { PeriodDates } from "@/lib/signingDate";
import type { CorrectionComment } from "@silabos/shared/lib/correctionComments";
import { setTemplateRuntime } from "@/lib/blocks/runtime";
import type { DocumentStyle, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types";
import type { OptionBankEntry } from "@silabos/shared/lib/optionBank";
import type { DocumentNode } from "@silabos/shared/lib/templateDocument";
import { api, apiBlob } from "@/api/client";
import type { TemplateAppearance } from "@/api/template";
import type { DocumentField } from "@/types/configuration";
import type { SignaturePayload, SignatureSummary } from "@/api/signatures";
import type { SyllabusEvent } from "@/api/reviews";

export type DocumentPresentation = {
  document?: DocumentStyle;
  appearance: TemplateAppearance;
  title: string;
  logos: { institution: string; faculty: string };
};

export type SyllabusRow = {
  id: string;
  subject: string;
  code: string;
  convocation: string;
  period: string;
  state:
    | "sin_iniciar"
    | "borrador"
    | "en_revision"
    | "correccion_solicitada"
    | "aprobado";
  /** El estado que ve cualquier rol: dice dónde está el sílabo. Lo calcula la API. */
  estado_visible: SyllabusVisibleStatus;
  iniciado_en: string | null;
  parallels: string[];
  /** Jornada del paralelo («Matutina», «Vespertina»…). */
  shift?: string | null;
  guardado_en: string | null;
  /** Si el proceso admite trabajo; sin él se entiende que sí. */
  proceso_disponibilidad?: ProcessAvailability;
};

export type SyllabusPage = {
  data: SyllabusRow[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
};

/** Los aprobados de una lista con sus filtros, también los de otras páginas. */
export type ApprovedSyllabi = { total: number; ids: string[] };

/** Por qué se guardó la copia: mientras escribía, al enviarlo o antes de que algo reemplazara lo escrito. */
export type VersionReason = "avance" | "envio" | "respuesta_borrada" | "copia_paralelo" | "recuperacion" | "cambio_plantilla" | "cambio_docente";
export type SyllabusVersion = { id: string; saved_at: string; reason: VersionReason; subject: string; parallel: string; period: string };
export type SyllabusVersionAnswer = {
  key: string;
  label: string;
  document: DocumentNode;
  /** La pregunta de hoy a la que se puede devolver; nula si ya no cabe en el formulario. */
  question: string | null;
  /** Dice lo mismo que el sílabo de hoy. */
  same: boolean;
};
export type SyllabusVersionDetail = SyllabusVersion & { sections: Array<{ title: string; answers: SyllabusVersionAnswer[] }> };

export type SyllabiResponse = {
  approved?: ApprovedSyllabi;
  filters: { q: string | null; state: string | null };
  syllabi: SyllabusPage;
  /** La carrera tiene un periodo académico abierto o en pausa. */
  convocation_open?: boolean;
  /** Lo que escribió en este periodo en paralelos que ya no están a su cargo. */
  kept_versions?: SyllabusVersion[];
};

export type SyllabusDetail = {
  id: string;
  subject: string;
  code: string;
  convocation: string;
  period: string;
  /** Inicio y fin del periodo: limitan la fecha de la ventana de firma. */
  period_dates?: PeriodDates | null;
  state: SyllabusRow["state"];
  estado_visible: SyllabusVisibleStatus;
  /** A quién le toca actuar, si le toca a quien mira, y qué admite el proceso. */
  responsable: SyllabusResponsible;
  pendiente_de_mi: boolean;
  proceso_disponibilidad: ProcessAvailability;
  version_bloqueo: number;
  editable?: boolean;
  edit_block_reason?: string | null;
  /** Pausa, cierre o plazo vencido: la franja ya lo explica y no se repite en el sílabo. */
  edit_blocked_by_convocation?: boolean;
  approved_revision_id?: string | null;
  /** Envíos del docente, del más antiguo al más reciente. */
  revisions?: Array<{ id: string; number: number; submitted_at: string; submitted_by: string; approved_at: string | null }>;
  /** Lo que ha pasado con el sílabo desde el primer envío, de lo más reciente a lo más antiguo. */
  timeline?: SyllabusEvent[];
  iniciado_en: string | null;
  parallels: string[];
  shift?: string | null;
  copy_sources?: Array<{ id: string; parallel: string; state: SyllabusRow["state"] }>;
  teachers: string[];
  template_variables?: Record<string, string>;
  definition?: TemplateDefinitionPayload;
  validation?: {
    version_bloqueo: number;
    blocking_errors: number;
    warnings: number;
    results: Array<{ field_id: string | null; code: string; severity: string; message: string }>;
  } | null;
  presentation: DocumentPresentation;
  sections: Array<{
    id: string;
    key: string;
    title: string;
    description: string | null;
    fields: SyllabusField[];
    orientation: 'portrait' | 'landscape';
  }>;
  review_stage?: "biblioteca" | "coordinacion" | "docente" | null;
  /** Banco de opciones de la carrera: textos que el docente pega en los campos y columnas marcados. */
  option_bank?: OptionBankEntry[];
  signatures?: SignatureSummary[];
  teacher_signature_required?: boolean;
  /** En corrección solicitada: el docente no ha cambiado nada desde que se la solicitaron. */
  unchanged_since_correction?: boolean;
  review_comments?: Array<{
    stage: "biblioteca" | "coordinacion";
    comment: string;
    commented_at: string;
    commented_by: string;
    revision_number: number;
    field_comments?: Array<CorrectionComment & { changed?: boolean }>;
  }>;
};

export type SyllabusField = DocumentField & {
  id: string;
  required: boolean;
  teacher_editable: boolean;
};

export const getTeacherSyllabi = (
  filters: { q?: string; state?: string; page?: number } = {},
) => {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.state && filters.state !== "all")
    query.set("state", filters.state);
  if (filters.page && filters.page > 1) query.set("page", String(filters.page));
  const suffix = query.size > 0 ? `?${query.toString()}` : "";

  return api<SyllabiResponse>(`/teacher/syllabi${suffix}`);
};

const rememberBlocks = <T extends { syllabus: SyllabusDetail }>(response: T): T => {
  setTemplateRuntime(response.syllabus.definition, response.syllabus.template_variables);
  return response;
};
export const getTeacherSyllabus = (syllabusId: string) =>
  api<{ syllabus: SyllabusDetail }>(`/teacher/syllabi/${syllabusId}`).then(rememberBlocks);
export const getTeacherSyllabusPdf = (syllabusId: string) => apiBlob(`/teacher/syllabi/${syllabusId}/pdf`);
export const startTeacherSyllabus = (syllabusId: string) =>
  api<{ message: string; syllabus: SyllabusDetail }>(
    `/teacher/syllabi/${syllabusId}/start`,
    { method: "POST" },
  ).then(rememberBlocks);
export const saveTeacherAnswer = (
  syllabusId: string,
  clave: string,
  version: number,
  valor: unknown,
) =>
  api<{ estado?: SyllabusDetail["state"]; version_bloqueo: number; guardado_en: string | null }>(
    `/teacher/syllabi/${syllabusId}/answers/${encodeURIComponent(clave)}`,
    {
      method: "PUT",
      body: JSON.stringify({ version_bloqueo: version, valor }),
    },
  );
export const copyTeacherSyllabus = (
  syllabusId: string,
  sourceId: string,
  version: number,
) =>
  api<{ message: string; syllabus: SyllabusDetail }>(
    `/teacher/syllabi/${syllabusId}/copy-from/${sourceId}`,
    { method: "POST", body: JSON.stringify({ version_bloqueo: version }) },
  );
export const getSyllabusVersions = (syllabusId: string) => api<{ versions: SyllabusVersion[] }>(`/teacher/syllabi/${syllabusId}/versions`);
export const getSyllabusVersion = (syllabusId: string, versionId: string) =>
  api<{ version: SyllabusVersionDetail }>(`/teacher/syllabi/${syllabusId}/versions/${versionId}`);
export const getKeptVersion = (versionId: string) => api<{ version: SyllabusVersionDetail }>(`/teacher/versions/${versionId}`);
/** Sin pregunta devuelve todas las respuestas que tenía esa versión. */
export const restoreSyllabusVersion = (syllabusId: string, versionId: string, version: number, question: string | null) =>
  api<{ message: string; syllabus: SyllabusDetail }>(`/teacher/syllabi/${syllabusId}/versions/${versionId}/restore`, {
    method: "POST",
    body: JSON.stringify({ version_bloqueo: version, ...(question === null ? {} : { pregunta: question }) }),
  });
export const validateTeacherSyllabus = (syllabusId: string) =>
  api<{
    message: string;
    validation: {
      version_bloqueo: number;
      blocking_errors: number;
      warnings: number;
      results: Array<{
        field_id: string | null;
        code: string;
        severity: string;
        message: string;
      }>;
    };
  }>(`/teacher/syllabi/${syllabusId}/validate`, { method: "POST" });
export const getTeacherSigningStatement = (syllabusId: string, version: number) =>
  api<{ statement: string; required: boolean }>(
    `/teacher/syllabi/${syllabusId}/signing-statement`,
    { method: "POST", body: JSON.stringify({ version_bloqueo: version }) },
  );
export const submitTeacherSyllabus = (
  syllabusId: string,
  version: number,
  idempotencyKey: string = crypto.randomUUID(),
  signature: SignaturePayload | null = null,
  deliveredOn: string | null = null,
) =>
  api<{ message: string; syllabus: SyllabusDetail }>(
    `/teacher/syllabi/${syllabusId}/submit`,
    {
      method: "POST",
      body: JSON.stringify({
        version_bloqueo: version,
        idempotency_key: idempotencyKey,
        ...(signature ? { signature } : {}),
        ...(deliveredOn ? { fecha_entrega: deliveredOn } : {}),
      }),
    },
  );
export type HistorySyllabus = {
  id: string;
  period: string;
  period_starts_on: string;
  period_ends_on: string;
  subject: string;
  parallels: string[];
  career: string;
  faculty: string | null;
  state: SyllabusRow["state"];
  estado_visible: SyllabusVisibleStatus;
};

export const getTeacherHistory = () => api<{ syllabi: HistorySyllabus[] }>("/teacher/history");
