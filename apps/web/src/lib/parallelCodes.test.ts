import { describe, expect, it } from 'vitest';
import { nextParallelCode, parallelCodeChoices } from '@/lib/parallelCodes';

const used = (...codes: string[]) => codes.map((code) => ({ code }));

describe('nextParallelCode', () => {
    it('empieza en A y toma la primera letra libre', () => {
        expect(nextParallelCode([])).toBe('A');
        expect(nextParallelCode([{ code: 'A' }, { code: 'c' }])).toBe('B');
        expect(nextParallelCode([{ code: ' a ' }, { code: 'B' }])).toBe('C');
    });

    it('sin letras libres no propone ninguna', () => {
        expect(nextParallelCode(used(...'ABCD'))).toBe('');
    });
});

describe('parallelCodeChoices', () => {
    it('ofrece de la A a la D sin las letras usadas, sin importar mayúsculas ni espacios', () => {
        expect(parallelCodeChoices(used('a', ' B ', 'C1'))).toEqual(['C', 'D']);
        expect(parallelCodeChoices([])).toEqual(['A', 'B', 'C', 'D']);
    });

    it('el código actual que no está entre las letras libres encabeza la lista tal como está escrito', () => {
        expect(parallelCodeChoices(used('A'), 'B1').slice(0, 2)).toEqual(['B1', 'B']);
        expect(parallelCodeChoices(used('B'), 'a').slice(0, 3)).toEqual(['a', 'A', 'C']);
        expect(parallelCodeChoices(used('A'), 'B').slice(0, 2)).toEqual(['B', 'C']);
    });
});
