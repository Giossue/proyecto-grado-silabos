import { describe, expect, it } from 'vitest';
import { LIBRARY_STATE_LABELS, libraryListed, libraryNote, libraryReviewState, libraryStateLabel, libraryStateTone } from './libraryStates';

describe('estados que ve Biblioteca', () => {
  it('solo nombra «Pendiente», «Revisado» y «Aprobado»', () => {
    expect(Object.values(LIBRARY_STATE_LABELS)).toEqual(['Pendiente', 'Revisado', 'Aprobado']);
    expect(['pendiente', 'atendido', 'firmado'].map(libraryStateLabel)).toEqual(['Pendiente', 'Revisado', 'Aprobado']);
    expect(['pendiente', 'atendido', 'firmado'].map(libraryStateTone)).toEqual(['warning', 'info', 'success']);
  });

  it('un estado anterior cuenta como «Revisado»', () => {
    expect(['devuelto', 'reemplazado', 'borrador'].map(libraryReviewState)).toEqual(['atendido', 'atendido', 'atendido']);
    expect(libraryStateLabel('reemplazado')).toBe('Revisado');
  });
});

describe('nota de un sílabo «Revisado»', () => {
  const revisado = { state: 'atendido', syllabusState: 'en_revision', verified: false, newer: false };

  it('firmado por Biblioteca y esperando al docente', () => {
    expect(libraryNote({ ...revisado, verified: true })).toBe('Falta la firma del docente');
  });

  it('devuelto por Biblioteca o reenviado y otra vez en Coordinación', () => {
    expect(libraryNote({ ...revisado, syllabusState: 'correccion_solicitada' })).toBe('Devuelto al docente');
    expect(libraryNote({ ...revisado, newer: true })).toBe('Devuelto al docente');
    expect(libraryNote({ ...revisado, verified: true, newer: true })).toBe('Devuelto al docente');
  });

  it('no explica «Pendiente», «Aprobado» ni lo que no sale en la lista', () => {
    expect(libraryNote({ ...revisado, state: 'pendiente' })).toBeNull();
    expect(libraryNote({ ...revisado, state: 'firmado', syllabusState: 'aprobado', verified: true })).toBeNull();
    expect(libraryNote({ ...revisado, syllabusState: 'borrador', verified: true })).toBeNull();
  });
});

describe('qué sale en la lista de Biblioteca', () => {
  it('un sílabo en borrador o sin iniciar no sale: es como un proceso nuevo', () => {
    expect(['borrador', 'sin_iniciar'].map(libraryListed)).toEqual([false, false]);
    expect(['en_revision', 'correccion_solicitada', 'aprobado'].map(libraryListed)).toEqual([true, true, true]);
  });
});
