import { describe, expect, it } from 'vitest';
import type { Session } from '@/api/session';
import { showsSidebarFor } from '@/composables/useShowsSidebar';

const as = (code: string): Session => ({ active_role: { code } }) as unknown as Session;

describe('showsSidebarFor', () => {
    it('Administración y Coordinación siempre ven el menú lateral', () => {
        expect(showsSidebarFor(as('administrador'), '/admin/periodos')).toBe(true);
        expect(showsSidebarFor(as('coordinador'), '/coordinacion/configuracion')).toBe(true);
    });

    it('Docente y Biblioteca no lo ven en sus pantallas, pero sí en Configuración', () => {
        expect(showsSidebarFor(as('docente'), '/docente/mis-silabos')).toBe(false);
        expect(showsSidebarFor(as('bibliotecario'), '/biblioteca/revisiones')).toBe(false);
        expect(showsSidebarFor(as('docente'), '/docente/configuracion')).toBe(true);
        expect(showsSidebarFor(as('bibliotecario'), '/biblioteca/configuracion?x=1')).toBe(true);
    });
});
