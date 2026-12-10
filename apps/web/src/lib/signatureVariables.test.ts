import { describe, expect, it } from 'vitest';
import { isSignatureVariable } from '@/lib/signatureVariables';

describe('variables de firma', () => {
  it('reconoce las firmas por su prefijo', () => {
    expect(isSignatureVariable('firma_docente')).toBe(true);
    expect(isSignatureVariable('nombre_carrera')).toBe(false);
  });
});
