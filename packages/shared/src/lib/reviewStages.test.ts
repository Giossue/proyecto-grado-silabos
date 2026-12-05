import { describe, expect, it } from 'vitest';
import { libraryStage } from './libraryStates';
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

describe('etapa que ve Biblioteca en su lista', () => {
  it('dice dónde está el sílabo mientras sigue en revisión', () => {
    expect(libraryStage({ outcome: null, syllabus_state: 'en_revision', review_stage: 'biblioteca' })).toBe('En biblioteca');
    expect(libraryStage({ outcome: 'firmado', syllabus_state: 'en_revision', review_stage: 'docente' })).toBe('Firma del docente');
    expect(libraryStage({ outcome: 'devuelto', syllabus_state: 'en_revision', review_stage: 'coordinacion' })).toBe('En coordinación');
  });

  it('no dice etapa fuera de revisión ni en un envío anterior', () => {
    expect(libraryStage({ outcome: 'firmado', syllabus_state: 'aprobado', review_stage: null })).toBeNull();
    expect(libraryStage({ outcome: 'reemplazado', syllabus_state: 'en_revision', review_stage: 'biblioteca' })).toBeNull();
  });
});
