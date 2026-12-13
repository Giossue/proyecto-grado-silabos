import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import { openTemplateEditor, saveTemplateDocument } from '@/api/template';
import type { TemplateForm } from '@silabos/shared/schemas/templateForm';

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  api: vi.fn().mockResolvedValue({ message: 'ok' }),
}));

const FORM: TemplateForm = { secciones: [] };
const sent = (): FormData => vi.mocked(api).mock.calls.at(-1)![1]!.body as FormData;

describe('la hoja de Word de la plantilla', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pide el editor con el formulario del borrador', async () => {
    await openTemplateEditor('oficial', FORM);

    expect(vi.mocked(api).mock.calls).toEqual([['/admin/template/oficial/document/editor', { method: 'POST', body: JSON.stringify({ formulario: FORM }) }]]);
  });

  it('guarda el documento con la clave de la hoja abierta', async () => {
    const file = new Blob(['docx']);
    await saveTemplateDocument('oficial', file, 'hoja-1');

    expect(vi.mocked(api).mock.calls[0]![0]).toBe('/admin/template/oficial/document');
    expect(vi.mocked(api).mock.calls[0]![1]!.method).toBe('PUT');
    expect(sent().get('hoja')).toBe('hoja-1');
    expect(sent().get('documento')).toBeInstanceOf(Blob);
  });

  it('manda el formulario en el mismo envío que el documento, para guardarlos juntos', async () => {
    const formulario: TemplateForm = { secciones: [{ clave: 'datos', titulo: 'Datos', ia_puede_leer: false, preguntas: [] }] };
    await saveTemplateDocument('oficial', new Blob(['docx']), null, formulario);

    expect([...sent().keys()]).toEqual(['documento', 'formulario']);
    expect(JSON.parse(sent().get('formulario') as string)).toEqual(formulario);
  });

  it('sin clave de la hoja guarda el documento solo', async () => {
    await saveTemplateDocument('oficial', new Blob(['docx']));

    expect([...sent().keys()]).toEqual(['documento']);
  });
});
