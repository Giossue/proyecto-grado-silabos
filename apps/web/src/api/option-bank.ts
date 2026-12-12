import { optionBankPath } from '@/api/careerScope';
import { api } from '@/api/client';
import type { NamedOptionEntry, OptionTarget } from '@silabos/shared/lib/optionBank';

export type { NamedOptionEntry, OptionTarget };

export type OptionBank = { entries: NamedOptionEntry[]; targets: OptionTarget[] };

export type OptionEntryInput = { name: string | null; options: string[]; targets: string[] };

type Saved = { message: string; entry: NamedOptionEntry };

const entryPath = (entryId: string, careerId: string | null): string => `${optionBankPath(careerId)}/${encodeURIComponent(entryId)}`;

export const optionBankKeys = {
  bank: (careerId: string | null) => ['option-bank', careerId ?? 'coordination'] as const,
};

export const getOptionBank = (careerId: string | null) => api<OptionBank>(optionBankPath(careerId));

export const createOptionEntry = (input: OptionEntryInput, careerId: string | null) =>
  api<Saved>(optionBankPath(careerId), { method: 'POST', body: JSON.stringify(input) });

export const updateOptionEntry = (entryId: string, input: OptionEntryInput, careerId: string | null) =>
  api<Saved>(entryPath(entryId, careerId), { method: 'PUT', body: JSON.stringify(input) });

export const deleteOptionEntry = (entryId: string, careerId: string | null) =>
  api<{ message: string }>(entryPath(entryId, careerId), { method: 'DELETE' });
