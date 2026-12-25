import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from '@/lib/toast';

const sonner = vi.hoisted(() => ({
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: sonner }));

describe('toast', () => {
    beforeEach(() => {
        Object.values(sonner).forEach((method) => method.mockReset());
    });

    it('elimina el punto final de cualquier tipo de aviso', () => {
        toast.success('Cambios guardados.');
        toast.info('Proceso en cola.   ');
        toast.warning('Revisa el campo');
        toast.error('No se pudo guardar.');
        toast.loading('Cargando');

        expect(sonner.success).toHaveBeenCalledWith('Cambios guardados', expect.objectContaining({ id: 'success:Cambios guardados' }));
        expect(sonner.info).toHaveBeenCalledWith('Proceso en cola', expect.objectContaining({ id: 'info:Proceso en cola' }));
        expect(sonner.warning).toHaveBeenCalledWith('Revisa el campo', expect.objectContaining({ id: 'warning:Revisa el campo', duration: 10000 }));
        expect(sonner.error).toHaveBeenCalledWith('No se pudo guardar', expect.objectContaining({ id: 'error:No se pudo guardar', duration: 10000 }));
        expect(sonner.loading).toHaveBeenCalledWith('Cargando', { id: 'loading:Cargando' });
    });

    it('el mismo aviso repetido usa el mismo id para no apilarse', () => {
        toast.success('Relación académica agregada.');
        toast.success('Relación académica agregada.');

        expect(sonner.success.mock.calls.map((call) => call[1].id)).toEqual(['success:Relación académica agregada', 'success:Relación académica agregada']);
    });

    it('respeta la duración pedida en errores', () => {
        toast.error('Falló', { duration: 3000 });

        expect(sonner.error).toHaveBeenCalledWith('Falló', expect.objectContaining({ id: 'error:Falló', duration: 3000 }));
    });

    it('cada aviso lleva su línea de tiempo con lo que dura, y el que se repite la reinicia; «cargando» no la lleva', () => {
        const line = (element: unknown) => (element as { props: { duration: number; run: number } }).props;
        toast.success('Guardado');
        toast.success('Guardado');
        toast.error('Falló', { duration: 3000 });
        toast.loading('Cargando');

        const [first, second] = sonner.success.mock.calls.map((call) => line(call[1].description));
        expect(first).toMatchObject({ duration: 4000, run: 1 });
        expect(second).toMatchObject({ duration: 4000, run: 2 });
        expect(line(sonner.error.mock.calls[0]![1].description)).toMatchObject({ duration: 3000 });
        expect(sonner.loading.mock.calls[0]![1].description).toBeUndefined();
    });

    it('lo que se quita sale con «Deshacer», y cada uno con su propio aviso', () => {
        const back = vi.fn();
        toast.undo('Fila quitada.', back);
        toast.undo('Fila quitada.', back);

        const [first, second] = sonner.info.mock.calls;
        expect(first![0]).toBe('Fila quitada');
        expect(first![1]).toMatchObject({ duration: 10000, action: { label: 'Deshacer', onClick: back } });
        expect(first![1].id).not.toBe(second![1].id);
    });
});
