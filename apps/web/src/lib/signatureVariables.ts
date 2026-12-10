export const SIGNATURE_PREFIX = 'firma_';

export const SIGNATURE_VARIABLES = ['firma_docente', 'firma_coordinador', 'firma_bibliotecario'] as const;

export const isSignatureVariable = (id: string): boolean => id.startsWith(SIGNATURE_PREFIX);
