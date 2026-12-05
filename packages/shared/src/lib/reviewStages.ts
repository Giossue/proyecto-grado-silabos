export type ReviewStage = 'coordinacion' | 'biblioteca' | 'docente';

export const REVIEW_STAGE_LABELS: Record<ReviewStage, string> = {
  coordinacion: 'En coordinación',
  biblioteca: 'En biblioteca',
  docente: 'Firma del docente',
};

export type StagedRevision = { approved: boolean; verified: boolean; finalTeacherSignature?: boolean | null };

export function reviewStage(revision: StagedRevision): ReviewStage | null {
  if (!revision.approved) return 'coordinacion';
  if (!revision.verified) return 'biblioteca';
  return revision.finalTeacherSignature === false ? null : 'docente';
}

export const reviewStageLabel = (stage: string | null | undefined): string =>
  stage && Object.hasOwn(REVIEW_STAGE_LABELS, stage) ? REVIEW_STAGE_LABELS[stage as ReviewStage] : '';
