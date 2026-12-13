import { describe, expect, it } from 'vitest';
import { reviewStage, reviewStageLabel } from './reviewStages';

describe('etapa de una revisión enviada', () => {
  it('va primero a Coordinación, después a Biblioteca y al final a la firma del docente', () => {
    expect(reviewStage({ approved: false, verified: false, finalTeacherSignature: true })).toBe('coordinacion');
    expect(reviewStage({ approved: true, verified: false, finalTeacherSignature: true })).toBe('biblioteca');
    expect(reviewStage({ approved: true, verified: true, finalTeacherSignature: true })).toBe('docente');
  });

  it('sigue en Coordinación aunque Biblioteca ya haya firmado una bibliografía igual', () => {
    expect(reviewStage({ approved: false, verified: true, finalTeacherSignature: true })).toBe('coordinacion');
  });

  it('termina sin firma final cuando el docente firmó al enviar', () => {
    expect(reviewStage({ approved: true, verified: true, finalTeacherSignature: false })).toBeNull();
    expect(reviewStage({ approved: true, verified: true })).toBe('docente');
  });

  it('nombra cada etapa', () => {
    expect(['coordinacion', 'biblioteca', 'docente', null, 'otra'].map(reviewStageLabel)).toEqual(['En coordinación', 'En biblioteca', 'Firma del docente', '', '']);
  });
});
