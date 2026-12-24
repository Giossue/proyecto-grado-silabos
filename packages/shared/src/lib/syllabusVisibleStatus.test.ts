import { describe, expect, it } from 'vitest';
import {
  availabilityLabel,
  availabilityNote,
  isSyllabusVisibleStatus,
  libraryOutcomeLabel,
  SYLLABUS_VISIBLE_STATUS_OPTIONS,
  SYLLABUS_VISIBLE_STATUSES,
  visibleStatusHint,
  visibleStatusLabel,
  visibleStatusResponsible,
  visibleStatusTone,
} from './syllabusVisibleStatus';

describe('estado visible del sílabo', () => {
  it('nombra cada estado diciendo dónde está el sílabo y quién pidió la corrección', () => {
    expect(SYLLABUS_VISIBLE_STATUSES.map(visibleStatusLabel)).toEqual([
      'Sin iniciar',
      'Borrador',
      'En coordinación',
      'En biblioteca',
      'Pendiente de firma docente',
      'Corrección solicitada por Coordinación',
      'Corrección solicitada por Biblioteca',
      'Aprobado',
    ]);
  });

  it('explica cada estado en una o dos frases, para la «i» del chip', () => {
    const hints = [...SYLLABUS_VISIBLE_STATUSES, 'en_revision', 'correccion_solicitada'].map(visibleStatusHint);
    expect(hints.filter((hint) => hint === '')).toEqual([]);
    // Las ayudas son cortas, como pide la regla de interfaz.
    expect(hints.filter((hint) => hint.length > 160)).toEqual([]);
    expect(visibleStatusHint('en_biblioteca')).toBe('Aprobado y firmado por Coordinación. Biblioteca revisa la bibliografía y la firma.');
    expect(visibleStatusHint('inventado')).toBe('');
  });

  it('dice a quién le toca actuar, y a nadie cuando ya está aprobado', () => {
    expect(SYLLABUS_VISIBLE_STATUSES.map(visibleStatusResponsible)).toEqual([
      'docente',
      'docente',
      'coordinacion',
      'biblioteca',
      'docente',
      'docente',
      'docente',
      null,
    ]);
  });

  it('reserva el verde para la aprobación final y marca las correcciones', () => {
    expect(visibleStatusTone('aprobado')).toBe('success');
    expect(SYLLABUS_VISIBLE_STATUSES.filter((state) => visibleStatusTone(state) === 'success')).toEqual(['aprobado']);
    expect(visibleStatusTone('correccion_biblioteca')).toBe('danger');
    expect(visibleStatusTone('pendiente_firma_docente')).toBe('warning');
  });

  it('ofrece como filtro los ocho del flujo normal, en el orden en que ocurren, sin los de compatibilidad', () => {
    expect(SYLLABUS_VISIBLE_STATUS_OPTIONS.map((option) => option.value)).toEqual(SYLLABUS_VISIBLE_STATUSES);
    expect(SYLLABUS_VISIBLE_STATUSES).toHaveLength(8);
    expect(SYLLABUS_VISIBLE_STATUSES).not.toContain('en_revision');
    expect(SYLLABUS_VISIBLE_STATUSES).not.toContain('correccion_solicitada');
  });

  it('entiende los valores de compatibilidad de los datos viejos', () => {
    expect(isSyllabusVisibleStatus('en_revision')).toBe(true);
    expect(visibleStatusLabel('en_revision')).toBe('En revisión');
    expect(visibleStatusLabel('correccion_solicitada')).toBe('Corrección solicitada');
    expect(visibleStatusResponsible('en_revision')).toBeNull();
  });

  it('no inventa nada con un valor desconocido', () => {
    expect(isSyllabusVisibleStatus('otra_cosa')).toBe(false);
    expect(visibleStatusLabel('otra_cosa')).toBe('Estado no disponible');
    expect(visibleStatusTone('otra_cosa')).toBe('neutral');
    expect(visibleStatusResponsible('otra_cosa')).toBeNull();
  });
});

describe('lo que hizo Biblioteca en una revisión', () => {
  it('se cuenta como historial, con sus propias palabras', () => {
    expect(['pendiente', 'firmado', 'devuelto', 'reemplazado'].map(libraryOutcomeLabel)).toEqual([
      'Pendiente',
      'Verificada',
      'Corrección solicitada',
      'Reemplazada',
    ]);
    expect(libraryOutcomeLabel('otra')).toBe('');
  });
});

describe('disponibilidad del proceso', () => {
  it('distingue la pausa, el cierre y el plazo vencido', () => {
    expect(['en_pausa', 'cerrado', 'plazo_vencido'].map(availabilityLabel)).toEqual(['En pausa', 'Proceso cerrado', 'Plazo vencido']);
    expect(availabilityNote('en_pausa')).toContain('se reanude');
    expect(availabilityNote('cerrado')).toContain('solo para consulta');
  });

  it('no dice nada cuando el proceso está disponible', () => {
    expect(availabilityLabel('disponible')).toBe('');
    expect(availabilityNote('disponible')).toBe('');
    expect(availabilityLabel('otra')).toBe('');
  });
});
