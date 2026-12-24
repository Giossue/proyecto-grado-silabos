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

export const formatCount = (value: number): string => counts.format(value);

export const formatMoney = (value: number, currency: string): string => `${money.format(value)} ${currency}`;

export const counted = (value: number, one: string, many: string): string => `${formatCount(value)} ${value === 1 ? one : many}`;
