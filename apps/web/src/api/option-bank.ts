import { optionBankPath } from '@/api/careerScope';
import { api } from '@/api/client';
import { withReplaceConfirmation } from '@/lib/replaceNotice';
import type { NamedOptionEntry, OptionSubject, OptionTarget } from '@silabos/shared/lib/optionBank';

export type { NamedOptionEntry, OptionSubject, OptionTarget };

/** `lost_targets` and `lost_subjects` count the fields and subjects the group had and the template or the curricula no longer have. */
export type BankEntry = NamedOptionEntry & { lost_targets?: number; lost_subjects?: number; version?: string };

export type OptionBank = { entries: BankEntry[]; targets: OptionTarget[]; subjects: OptionSubject[] };

export type OptionEntryInput = { name: string | null; options: string[]; targets: string[]; cycles: number[]; subjects: string[] };

type Saved = { message: string; entry: BankEntry };

const entryPath = (entryId: string, careerId: string | null): string => `${optionBankPath(careerId)}/${encodeURIComponent(entryId)}`;

export const optionBankKeys = {
  bank: (careerId: string | null) => ['option-bank', careerId ?? 'coordination'] as const,
};

export const getOptionBank = (careerId: string | null) => api<OptionBank>(optionBankPath(careerId));

export const createOptionEntry = (input: OptionEntryInput, careerId: string | null) =>
  api<Saved>(optionBankPath(careerId), { method: 'POST', body: JSON.stringify(input) });

export const updateOptionEntry = (entryId: string, input: OptionEntryInput, careerId: string | null, version?: string) =>
  withReplaceConfirmation(version, optionBankKeys.bank(careerId), (edited) => api<Saved>(entryPath(entryId, careerId), { method: 'PUT', body: JSON.stringify({ ...input, ...edited }) }));

export const deleteOptionEntry = (entryId: string, careerId: string | null) =>
  api<{ message: string }>(entryPath(entryId, careerId), { method: 'DELETE' });
