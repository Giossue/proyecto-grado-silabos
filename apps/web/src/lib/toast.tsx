import type { ReactNode } from 'react';
import { toast as sonnerToast } from 'sonner';

type ToastMessage = Parameters<typeof sonnerToast>[0];
type ToastOptions = Parameters<typeof sonnerToast>[1];

const normalizeMessage = (message: ToastMessage): ToastMessage =>
    typeof message === 'string' ? message.replace(/\.\s*$/, '') : message;

const LONG_TOAST_MS = 10000;
const DEFAULT_TOAST_MS = 4000;

/** Cuántas veces salió cada aviso con el mismo id: la línea de tiempo vuelve a empezar cada vez. */
const runs = new Map<string | number, number>();

/** La línea que se va acabando bajo el texto del aviso; dura lo mismo que el aviso en pantalla. */
function TimeLine({ duration, run, children }: { duration: number; run: number; children?: ReactNode }) {
    return (
        <>
            {children}
            <span data-slot="toast-track" aria-hidden="true" className="toast-track">
                <span key={run} data-slot="toast-bar" className="toast-bar" style={{ animationDuration: `${duration}ms` }} />
            </span>
        </>
    );
}

const show = (
    type: 'success' | 'info' | 'warning' | 'error' | 'loading',
    message: ToastMessage,
    options?: ToastOptions,
): string | number => {
    const text = normalizeMessage(message);
    const id = options?.id ?? (typeof text === 'string' ? `${type}:${text}` : undefined);
    const merged: NonNullable<ToastOptions> = {
        ...(id ? { id } : {}),
        ...(type === 'error' || type === 'warning' ? { duration: LONG_TOAST_MS } : {}),
        ...options,
    };
    const shown = merged.duration ?? DEFAULT_TOAST_MS;
    if (type === 'loading' || !Number.isFinite(shown)) return sonnerToast[type](text, merged);

    const run = id === undefined ? 0 : (runs.get(id) ?? 0) + 1;
    if (id !== undefined) runs.set(id, run);

    return sonnerToast[type](text, {
        ...merged,
        description: (
            <TimeLine duration={shown} run={run}>
                {typeof merged.description === 'function' ? merged.description() : merged.description}
            </TimeLine>
        ),
    });
};

let undos = 0;

export const toast = {
    success: (message: ToastMessage, options?: ToastOptions) =>
        show('success', message, options),
    info: (message: ToastMessage, options?: ToastOptions) =>
        show('info', message, options),
    warning: (message: ToastMessage, options?: ToastOptions) =>
        show('warning', message, options),
    error: (message: ToastMessage, options?: ToastOptions) =>
        show('error', message, options),
    loading: (message: ToastMessage, options?: ToastOptions) =>
        show('loading', message, options),
    /** Dice qué se quitó y deja deshacerlo mientras el aviso está en pantalla. */
    undo: (message: string, onUndo: () => void) =>
        show('info', message, { id: `undo:${(undos += 1)}`, duration: LONG_TOAST_MS, action: { label: 'Deshacer', onClick: onUndo } }),
    dismiss: sonnerToast.dismiss,
};
