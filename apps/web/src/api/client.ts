import { unattended } from '@/lib/sessionActivity';
import { withoutFinalPeriod } from '@/lib/utils';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: Record<string, string[]> = {},
    readonly payload: Record<string, unknown> = {},
  ) {
    super(withoutFinalPeriod(message));
    this.errors = Object.fromEntries(Object.entries(errors).map(([field, messages]) => [field, messages.map(withoutFinalPeriod)]));
  }
}

const baseUrl = '';

const FAILED = 'No se pudo completar la solicitud';

const failureText = (status: number, message: string | undefined, fallback: string): string =>
  status >= 500 && message === 'Server Error' ? fallback : (message ?? fallback);

const isReadOnlyRequest = (method: string): boolean => method === 'GET' || method === 'HEAD';

const notifyUnauthorized = (): void => {
  window.dispatchEvent(new CustomEvent('silabos:unauthorized'));
};

/** Una mutación terminó bien: lo que depende de los datos (la guía «Antes de empezar») se refresca sin recargar. */
const notifyMutated = (method: string): void => {
  if (!isReadOnlyRequest(method)) window.dispatchEvent(new CustomEvent('silabos:mutated'));
};

const ROLE_REQUIRED_MESSAGE = 'Seleccione un rol vigente';

const notifyRoleRequired = (): void => {
  window.dispatchEvent(new CustomEvent('silabos:role-required'));
};

/** El rol en uso pudo cambiar en otra pantalla: se comprueba antes de dar el permiso por perdido. */
const notifyForbidden = (): void => {
  window.dispatchEvent(new CustomEvent('silabos:forbidden'));
};

const sendApiRequest = (path: string, init: RequestInit): Promise<Response> => {
  const isFormData = init.body instanceof FormData;

  return fetch(`${baseUrl}/api/v1${path}`, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(unattended() ? { 'X-Session-Idle': '1' } : {}),
      ...(init.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    ...init,
  });
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();

  const response = await sendApiRequest(path, init);

  if (response.status === 401) notifyUnauthorized();

  if (response.status === 204) {
    notifyMutated(method);
    return undefined as T;
  }

  const payload = (await response.json().catch(() => ({}))) as {
    message?: string;
    errors?: Record<string, string[]>;
  };

  if (response.status === 409 && payload.message === ROLE_REQUIRED_MESSAGE) notifyRoleRequired();
  if (response.status === 403) notifyForbidden();

  if (!response.ok) {
    throw new ApiError(failureText(response.status, payload.message, FAILED), response.status, payload.errors, payload);
  }

  notifyMutated(method);
  return payload as T;
}

export async function apiFile(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    credentials: 'include',
    headers: { Accept: 'application/octet-stream' },
    ...init,
  });

  if (response.status === 401) notifyUnauthorized();

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { message?: string; errors?: Record<string, string[]> };
    throw new ApiError(failureText(response.status, payload.message, 'No se pudo descargar el archivo'), response.status, payload.errors ?? {});
  }

  return response;
}

export const apiBlob = async (path: string, init: RequestInit = {}): Promise<Blob> => (await apiFile(path, init)).blob();
