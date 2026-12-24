import { describe, expect, it } from 'vitest';
import { getInitials } from '@/composables/useInitials';

describe('iniciales de una persona', () => {
    it.each([
        ['Josué Eduardo Pintado Narváez', 'JP'],
        ['Ana Pérez López', 'AP'],
        ['ángel mora', 'ÁM'],
        ['Administrador', 'A'],
        ['  ', ''],
        [undefined, ''],
    ])('de «%s» salen «%s»', (name, initials) => {
        expect(getInitials(name)).toBe(initials);
    });
});
