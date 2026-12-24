import { splitName } from '@/lib/personName';

export type UseInitialsReturn = {
    getInitials: (fullName?: string) => string;
};

function getInitial(name: string): string {
    return Array.from(name)[0] ?? '';
}

/** La del primer nombre y la del primer apellido. */
export function getInitials(fullName?: string): string {
    const { nombres, apellidos } = splitName(fullName ?? '');

    return `${getInitial(nombres)}${getInitial(apellidos)}`.toUpperCase();
}

export function useInitials(): UseInitialsReturn {
    return { getInitials };
}
