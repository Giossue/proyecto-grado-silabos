import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import { createOptionEntry, deleteOptionEntry, getOptionBank, updateOptionEntry } from '@/api/option-bank';

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  api: vi.fn().mockResolvedValue({ message: 'ok' }),
}));

describe('banco de opciones', () => {
  beforeEach(() => vi.clearAllMocks());

  it('Coordinación lee, agrega, guarda y elimina en su banco', async () => {
    await getOptionBank(null);
    await createOptionEntry({ name: 'Habilidades', options: ['Trabajo en equipo', 'Liderazgo'], targets: ['habilidades'], cycles: [], subjects: [] }, null);
    await updateOptionEntry('o1', { name: null, options: ['Una'], targets: ['a', 'b'], cycles: [1], subjects: ['s1'] }, null);
    await deleteOptionEntry('o1', null);

    expect(vi.mocked(api).mock.calls).toEqual([
      ['/coordination/option-bank'],
      ['/coordination/option-bank', { method: 'POST', body: JSON.stringify({ name: 'Habilidades', options: ['Trabajo en equipo', 'Liderazgo'], targets: ['habilidades'], cycles: [], subjects: [] }) }],
      ['/coordination/option-bank/o1', { method: 'PUT', body: JSON.stringify({ name: null, options: ['Una'], targets: ['a', 'b'], cycles: [1], subjects: ['s1'] }) }],
      ['/coordination/option-bank/o1', { method: 'DELETE' }],
    ]);
  });

  it('Administración usa el banco de la carrera indicada', async () => {
    await getOptionBank('carrera-9');
    await createOptionEntry({ name: null, options: ['y'], targets: ['t'], cycles: [], subjects: [] }, 'carrera-9');
    await updateOptionEntry('o 2', { name: null, options: ['y'], targets: ['t'], cycles: [], subjects: [] }, 'carrera-9');
    await deleteOptionEntry('o 2', 'carrera-9');

    expect(vi.mocked(api).mock.calls.map((call) => call[0])).toEqual([
      '/admin/careers/carrera-9/option-bank',
      '/admin/careers/carrera-9/option-bank',
      '/admin/careers/carrera-9/option-bank/o%202',
      '/admin/careers/carrera-9/option-bank/o%202',
    ]);
  });
});
