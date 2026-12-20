import { api } from '@/api/client';

export type SignatureRole = 'docente' | 'coordinacion' | 'biblioteca';

export type SignaturePayload = { statement: string; cms: string };

export type SignatureSummary = { role: SignatureRole; name: string; signed_at: string };

export const SIGNATURE_ROLE_LABELS: Record<SignatureRole, string> = {
  docente: 'Docente',
  coordinacion: 'Coordinación',
  biblioteca: 'Biblioteca',
};

export type PublicSignature = {
  code: string;
  role: SignatureRole;
  holder: string;
  holder_identification: string | null;
  issuer: string;
  serial: string;
  signed_at: string;
  certificate_valid_until: string;
  subject: string;
  subject_code: string;
  parallel: string;
  period: string;
  career: string;
};

export const getPublicSignature = (code: string) => api<PublicSignature>(`/signatures/verification/${encodeURIComponent(code)}`);
