import { useEffect } from 'react';
import { signal, type ReadonlySignal } from '@/lib/signal';

const hidden = signal(0);

export const sidebarHidden = hidden as ReadonlySignal<number>;

export function useHiddenSidebar(active = true): void {
    useEffect(() => {
        if (!active) return;
        hidden.value += 1;
        return () => {
            hidden.value -= 1;
        };
    }, [active]);
}
