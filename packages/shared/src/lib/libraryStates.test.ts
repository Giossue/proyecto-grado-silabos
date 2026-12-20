import { describe, expect, it } from 'vitest';
import { LIBRARY_LIST_STATES, LIBRARY_STATE_LABELS, libraryListed, libraryReviewState } from './libraryStates';

describe('estados que ve Biblioteca', () => {
  it('la lista solo ofrece lo pendiente y lo ya firmado', () => {
    expect(LIBRARY_LIST_STATES).toEqual(['pendiente', 'firmado']);
    expect(Object.keys(LIBRARY_STATE_LABELS)).toEqual(['pendiente', 'atendido', 'firmado']);
  });

  it('un estado anterior cuenta como atendido', () => {
    expect(['devuelto', 'reemplazado', 'borrador'].map(libraryReviewState)).toEqual(['atendido', 'atendido', 'atendido']);
  });
});

describe('qué sale en la lista de Biblioteca', () => {
  it('un sílabo en borrador o sin iniciar no sale: es como un proceso nuevo', () => {
    expect(['borrador', 'sin_iniciar'].map(libraryListed)).toEqual([false, false]);
    expect(['en_revision', 'correccion_solicitada', 'aprobado'].map(libraryListed)).toEqual([true, true, true]);
  });
});
