import { describe, expect, it } from 'vitest';
import { LIBRARY_LIST_STATES, LIBRARY_STATE_LABELS, libraryListed, libraryReviewState, libraryStateLabel, libraryStateTone } from './libraryStates';

describe('estados que ve Biblioteca', () => {
  it('la lista solo ofrece «Pendiente» y «Aprobado»; «Corrección solicitada» queda para un envío viejo', () => {
    expect(LIBRARY_LIST_STATES.map(libraryStateLabel)).toEqual(['Pendiente', 'Aprobado']);
    expect(Object.values(LIBRARY_STATE_LABELS)).toEqual(['Pendiente', 'Corrección solicitada', 'Aprobado']);
    expect(['pendiente', 'atendido', 'firmado'].map(libraryStateLabel)).toEqual(['Pendiente', 'Corrección solicitada', 'Aprobado']);
    expect(['pendiente', 'atendido', 'firmado'].map(libraryStateTone)).toEqual(['warning', 'info', 'success']);
  });

  it('un estado anterior cuenta como una corrección solicitada', () => {
    expect(['devuelto', 'reemplazado', 'borrador'].map(libraryReviewState)).toEqual(['atendido', 'atendido', 'atendido']);
    expect(libraryStateLabel('reemplazado')).toBe('Corrección solicitada');
  });
});

describe('qué sale en la lista de Biblioteca', () => {
  it('un sílabo en borrador o sin iniciar no sale: es como un proceso nuevo', () => {
    expect(['borrador', 'sin_iniciar'].map(libraryListed)).toEqual([false, false]);
    expect(['en_revision', 'correccion_solicitada', 'aprobado'].map(libraryListed)).toEqual([true, true, true]);
  });
});
