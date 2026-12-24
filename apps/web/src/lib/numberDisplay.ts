import { DISPLAY_LOCALE } from '@/lib/dateDisplay';

export const formatNumericDisplay = (value: unknown): string => {
    if (value === null || value === undefined || value === '') {
        return '—';
    }

    const numeric = Number(value);

    return Number.isFinite(numeric) ? String(numeric) : String(value);
};

const counts = new Intl.NumberFormat(DISPLAY_LOCALE, { useGrouping: 'always' });
const money = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const dollars = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: 'always' });

export const formatCount = (value: number): string => counts.format(value);

const SMALLEST_SHOWN = 0.001;

export const formatDollars = (value: number | null): string => {
    if (value === null) return '—';

    return value > 0 && value < SMALLEST_SHOWN ? `menos de ${dollars.format(SMALLEST_SHOWN)} USD` : `${dollars.format(value)} USD`;
};

export const formatMoney = (value: number, currency: string): string => `${money.format(value)} ${currency}`;

export const counted = (value: number, one: string, many: string): string => `${formatCount(value)} ${value === 1 ? one : many}`;
