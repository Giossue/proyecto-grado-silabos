# Certificado compartido para pruebas de firma

Permitir en la instalación de pruebas un certificado específico compartido sin aceptar cualquier certificado desconocido. La configuración queda apagada por defecto y no contiene claves privadas.

## Specs

- S1 — El 2026-11-30 el usuario pide permitir un único archivo .p12 compartido en las pruebas docentes que se hacen en línea.
- S2 — Una huella SHA-256 de certificado configurada explícitamente permite ese certificado; los demás siguen sujetos a la validación de entidades existente. La firma CMS y la vigencia siguen verificándose.
- S3 — La opción no está habilitada por defecto. No incluir la clave privada ni la contraseña en configuración, registros o repositorio.
- S4 — El usuario indica que esto es solo para pruebas y pide volver a la normalidad después: retirar la excepción por huella y resolver la comprobación del titular antes del uso definitivo.

## Tasks

- [x] T1 (S1–S3) — Implementar y verificar la excepción por huella, documentar la configuración y el alcance.
- [ ] T2 (S4) — Al terminar las pruebas, retirar `SIGNATURE_TEST_CERT_SHA256` del despliegue y del código y decidir la verificación del titular (`odd/tasks/verificacion-titular-firma.md`).

## Log

- L1 (2026-11-30) — «mmm eso no podemos quitarlo? para que permita nomás un unico .p12». Las pruebas son con docentes en una instalación en línea que aún no es final. Se usa una excepción limitada al certificado de prueba, en lugar de aceptar cualquier certificado.

- L2 (2026-11-30) — La excepción se habilita únicamente con `SIGNATURE_TEST_CERT_SHA256`; coincide con el certificado del firmante y mantiene firma CMS y vigencia. Pruebas: 124 y tsc sin errores. También se probó el .p12 local con ajustes de producción: huella correcta aceptada y distinta rechazada. La huella pública está en `firmas/.env.local`. Aún no está desplegado.
- L3 (2026-11-30) — «ok, pushea y tenlo en mente para luego regresarlo a la normalidad, porque es solo para pruebas». T2 queda pendiente hasta que terminen las pruebas; no hay una fecha fijada.
