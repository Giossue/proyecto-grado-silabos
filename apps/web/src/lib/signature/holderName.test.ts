import { describe, expect, it } from 'vitest';
import { sameHolderName } from './holderName';

describe('sameHolderName', () => {
  it('ignora mayúsculas, tildes, espacios de más y el orden de las palabras', () => {
    expect(sameHolderName('JOSÉ  ANDRÉS PÉREZ', 'Pérez José Andrés')).toBe(true);
    expect(sameHolderName(' maria   jose lopez ', 'MARÍA JOSÉ LÓPEZ')).toBe(true);
    expect(sameHolderName('ÑANDÚ GARCÍA', 'ñandu garcia')).toBe(true);
  });

  it('distingue a otra persona o un nombre incompleto', () => {
    expect(sameHolderName('JOSE ANDRES PEREZ', 'Ana Pérez')).toBe(false);
    expect(sameHolderName('JOSE ANDRES PEREZ LOPEZ', 'José Andrés Pérez')).toBe(false);
    expect(sameHolderName('ANA ANA', 'Ana')).toBe(false);
  });
});
