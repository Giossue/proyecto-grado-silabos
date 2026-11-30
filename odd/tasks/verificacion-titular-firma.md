# Verificación del titular de la firma

El 2026-11-30 el usuario pidió quitar temporalmente la comparación entre el nombre de la cuenta y el titular del certificado y dejar anotado el tema para decidir después cómo proceder.

La firma CMS y la vigencia del certificado siguen verificándose. Se guarda el titular del certificado junto con la cuenta que realizó la acción, pero actualmente no se comprueba que correspondan a la misma persona. Esto permite que una cuenta firme con el certificado válido de otra persona.

Pendiente: definir con el usuario cómo verificar la identidad del firmante antes de volver a exigir una coincidencia. La comparación anterior está en `holderMatcher.ts`; exigía las mismas palabras, sin importar orden, mayúsculas ni tildes.
