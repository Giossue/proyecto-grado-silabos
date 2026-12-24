import { DISPLAY_LOCALE } from '@/lib/dateDisplay';

export const formatNumericDisplay = (value: unknown): string => {
    if (value === null || value === undefined || value === '') {
        return '—';
    }

    const numeric = Number(value);

    return Number.isFinite(numeric) ? String(numeric) : String(value);
};

const counts = new Intl.NumberFormat(DISPLAY_LOCALE, { useGrouping: 'always' });
const dollars = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: 'always' });

export const formatCount = (value: number): string => counts.format(value);

export const formatDollars = (value: number | null): string => (value === null ? '—' : `${dollars.format(value)} USD`);

export const counted = (value: number, one: string, many: string): string => `${formatCount(value)} ${value === 1 ? one : many}`;
