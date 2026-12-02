import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({ api: vi.fn() }));

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  api,
}));

import { ApiError } from '@/api/client';
import { createParallels, replaceParallelTeacher, deleteCurriculumSubject, getSubjectProfile, saveSubjectProfile, updateCurriculumConfiguration } from '@/api/career-academics';
import { updateManagedUser } from '@/api/admin-users';
import { answerPurge, isPurgeCancelled } from '@/lib/purgeNotice';
import { toast } from '@/lib/toast';
import { purgeQuestion } from '@/state/shellDialogs';

vi.mock('@/lib/toast', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const purgeError = () => new ApiError('purga', 422, {
  purge_required: ['Este cambio reemplazará 1 sílabo'],
  purge_count: ['1'],
});

const noticeError = () => new ApiError('aviso', 422, {
  purge_required: ['El periodo académico 2026-2027 ya finalizó.'],
  purge_count: ['0'],
  purge_mode: ['convocatoria_finalizada'],
});

const settle = async (): Promise<void> => {
  for (let round = 0; round < 5; round += 1) await Promise.resolve();
};

/** Answers the purge question the screen would show, once it is asked. */
const answer = async (confirmed: boolean): Promise<string | undefined> => {
  await settle();
  const message = purgeQuestion.value?.message;
  answerPurge(confirmed);
  return message;
};

describe('career academics API purge, asking first', () => {
  beforeEach(async () => {
    api.mockReset();
    vi.mocked(toast.info).mockReset();
    vi.mocked(toast.error).mockReset();
    while (purgeQuestion.value) await answer(false);
  });

  it('asks with the server message and resends with confirm_purge only after «Continuar»', async () => {
    api.mockRejectedValueOnce(purgeError()).mockResolvedValueOnce({ message: 'ok' });

    const saving = updateCurriculumConfiguration('career-1', { cycle_count: 9 });
    await settle();
    expect(api).toHaveBeenCalledTimes(1);
    expect(await answer(true)).toBe('Este cambio reemplazará 1 sílabo');

    await expect(saving).resolves.toEqual({ message: 'ok' });
    expect(api).toHaveBeenCalledTimes(2);
    expect(api).toHaveBeenLastCalledWith('/coordination/academic/curriculum/career-1/configuration', {
      method: 'PATCH',
      body: JSON.stringify({ cycle_count: 9, confirm_purge: true }),
    });
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('«Cancelar» sends nothing more and rejects with a cancellation, not an error', async () => {
    api.mockRejectedValueOnce(purgeError());

    const saving = replaceParallelTeacher('p1', 'u2');
    expect(await answer(false)).toBe('Este cambio reemplazará 1 sílabo');

    const reason = await saving.catch((error: unknown) => error);
    expect(isPurgeCancelled(reason)).toBe(true);
    expect(reason).not.toBeInstanceOf(ApiError);
    expect(api).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('a finished academic period notice also asks before resending', async () => {
    const payload = { subject_id: 's', codes: ['Z'], shift: 'matutina', user_id: 'u' };
    api.mockRejectedValueOnce(noticeError()).mockResolvedValueOnce({ message: 'ok' });
    const creating = createParallels(payload);
    expect(await answer(true)).toContain('El periodo académico 2026-2027 ya finalizó');
    await expect(creating).resolves.toEqual({ message: 'ok' });
    expect(api).toHaveBeenLastCalledWith('/coordination/academic/parallels', {
      method: 'POST',
      body: JSON.stringify({ ...payload, confirm_purge: true }),
    });

    api.mockRejectedValueOnce(noticeError()).mockResolvedValueOnce({ message: 'ok' });
    const deleting = deleteCurriculumSubject('career-1', 'subject-1');
    await answer(true);
    await deleting;
    expect(api).toHaveBeenLastCalledWith('/coordination/academic/curriculum/career-1/subjects/subject-1', { method: 'DELETE', body: JSON.stringify({ confirm_purge: true }) });

    api.mockRejectedValueOnce(noticeError()).mockResolvedValueOnce({ message: 'ok' });
    const updating = updateManagedUser('user-1', { nombre: 'A', correo_electronico: 'a@b.ec', role_code: 'coordinador', career_id: 'c', replace_coordinator: true });
    await answer(true);
    await updating;
    expect(JSON.parse(String(api.mock.lastCall?.[1].body))).toMatchObject({ replace_coordinator: true, confirm_purge: true });
  });

  it('a bulk change answered before starting is sent as given, without asking again', async () => {
    api.mockResolvedValueOnce({ message: 'ok' }).mockRejectedValueOnce(purgeError());

    await replaceParallelTeacher('p1', 'u2', 'confirmed');
    expect(api).toHaveBeenLastCalledWith('/coordination/academic/parallels/p1/teacher', { method: 'PUT', body: JSON.stringify({ user_id: 'u2', confirm_purge: true }) });

    await expect(replaceParallelTeacher('p2', 'u2', 'unconfirmed')).rejects.toThrow('purga');
    await settle();
    expect(purgeQuestion.value).toBeNull();
  });

  it('does not ask for errors that are not a purge request', async () => {
    api.mockRejectedValueOnce(new ApiError('Datos inválidos', 422, { user_id: ['Obligatorio'] }));

    await expect(replaceParallelTeacher('p1', 'u2')).rejects.toThrow('Datos inválidos');
    expect(api).toHaveBeenCalledTimes(1);
    expect(purgeQuestion.value).toBeNull();
  });

  it('does not loop when the confirmed resend is also rejected', async () => {
    api.mockRejectedValueOnce(purgeError()).mockRejectedValueOnce(purgeError());

    const saving = replaceParallelTeacher('p1', 'u2');
    await answer(true);
    await expect(saving).rejects.toThrow('purga');
    expect(api).toHaveBeenCalledTimes(2);
    expect(api).toHaveBeenLastCalledWith('/coordination/academic/parallels/p1/teacher', { method: 'PUT', body: JSON.stringify({ user_id: 'u2', confirm_purge: true }) });
    await settle();
    expect(purgeQuestion.value).toBeNull();
  });
});

describe('subject profile API', () => {
  beforeEach(() => {
    api.mockReset();
    vi.mocked(toast.info).mockReset();
  });

  it('reads and saves the profile values through the versioned API', async () => {
    const values = { 'field-1': { type: 'doc', content: [{ type: 'paragraph' }] } };
    api.mockResolvedValue({ fields: [], values, complete: false });
    await getSubjectProfile('subject-1');
    await saveSubjectProfile('subject-1', values);
    expect(api).toHaveBeenNthCalledWith(1, '/academic/asignaturas/subject-1/ficha');
    expect(api).toHaveBeenNthCalledWith(2, '/academic/asignaturas/subject-1/ficha', {
      method: 'PUT', body: JSON.stringify({ values }),
    });
  });

  it('does not resend a change that removes teachers\' own text: the screen asks first, then sends it confirmed', async () => {
    const values = { 'field-1': { type: 'doc', content: [{ type: 'paragraph' }] } };
    const loss = new ApiError('Pierde texto', 422, { purge_required: ['Este cambio quitará el texto propio del docente en 1 sílabo.'], purge_mode: ['texto_propio'] });
    api.mockRejectedValueOnce(loss);
    await expect(saveSubjectProfile('subject-1', values)).rejects.toBe(loss);
    expect(api).toHaveBeenCalledTimes(1);
    expect(purgeQuestion.value).toBeNull();

    api.mockResolvedValueOnce({ fields: [], values, complete: true });
    await saveSubjectProfile('subject-1', values, true);
    expect(api).toHaveBeenLastCalledWith('/academic/asignaturas/subject-1/ficha', { method: 'PUT', body: JSON.stringify({ values, confirm_purge: true }) });
  });
});
