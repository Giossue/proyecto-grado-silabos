export type ReviewStage = 'coordinacion' | 'biblioteca' | 'docente';

export type StagedRevision = { approved: boolean; verified: boolean; finalTeacherSignature?: boolean | null };

export function reviewStage(revision: StagedRevision): ReviewStage | null {
  if (!revision.approved) return 'coordinacion';
  if (!revision.verified) return 'biblioteca';
  return revision.finalTeacherSignature === false ? null : 'docente';
}
