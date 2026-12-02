import { signal } from '@/lib/signal';

export const logoutConfirmOpen = signal(false);

/** The change waiting for the person to accept what it deletes or sends back to draft (`askPurge`). */
export type PurgeQuestion = { message: string; resolve: (confirmed: boolean) => void };
export const purgeQuestion = signal<PurgeQuestion | null>(null);
