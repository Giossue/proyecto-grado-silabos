import { optionBankPath } from '@/api/careerScope';
import { api } from '@/api/client';
import type { NamedOptionEntry, OptionSubject, OptionTarget } from '@silabos/shared/lib/optionBank';

export type { NamedOptionEntry, OptionSubject, OptionTarget };

/** `lost_targets` and `lost_subjects` count the fields and subjects the group had and the template or the curricula no longer have. */
export type BankEntry = NamedOptionEntry & { lost_targets?: number; lost_subjects?: number };

export type OptionBank = { entries: BankEntry[]; targets: OptionTarget[]; subjects: OptionSubject[] };

export type OptionEntryInput = { name: string | null; options: string[]; targets: string[]; cycles: number[]; subjects: string[] };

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

export type ProposedGroup = { name: string; options: string[]; targets: string[]; cycles: number[]; subjects: string[] };

export type OptionBankProposal = { id: string; state: 'pendiente' | 'lista' | 'fallida'; groups: ProposedGroup[]; error: string | null };

export type ProposalRequest = { documents: string[]; file: File | null; request: string };

const PROPOSALS = '/coordination/option-bank/proposals';

export const requestOptionBankProposal = ({ documents, file, request }: ProposalRequest) => {
  const body = new FormData();
  for (const id of documents) body.append('documents[]', id);
  if (file !== null) body.append('file', file);
  body.append('request', request);

  return api<{ proposal: OptionBankProposal }>(PROPOSALS, { method: 'POST', body });
};

export const getOptionBankProposal = (id: string) => api<{ proposal: OptionBankProposal }>(`${PROPOSALS}/${encodeURIComponent(id)}`);
