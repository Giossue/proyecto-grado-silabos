import type { SyllabusVisibleStatus } from '@silabos/shared/lib/syllabusVisibleStatus';
import { api } from '@/api/client';

export type ConvocationState = 'sin_iniciar' | 'preparacion' | 'en_curso' | 'cerrado';

export type ConvocationDetail = {
  convocation: {
    id: string;
    name: string;
    state: ConvocationState;
    process: { name: string; state: string };
    period: string;
    template: string;
    start_date: string | null;
    draft_deadline: string | null;
    counts: { total: number; not_started: number; draft: number; in_review: number; approved: number };
    syllabi: Array<{ id: string; subject: string; code: string; malla_id: string; state: string; estado_visible: SyllabusVisibleStatus; stage?: string | null; revision_id?: string | null; returned_by?: string | null; iniciado_en: string | null; parallels: string[]; teachers: string[] }>;
  };
};

export const getConvocation = (convocationId: string) => api<ConvocationDetail>(`/coordination/convocations/${convocationId}`);
