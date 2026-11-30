# Registro automático con cuenta institucional

Al ingresar por primera vez con Keycloak, crear la cuenta de Sílabos sin roles y explicar que Administración debe asignarle acceso. Conservar los bloqueos de cuentas inactivas y las verificaciones de identidad.

## Specs

- S1 — El usuario solicita el 2026-11-30 crear automáticamente la cuenta tras el ingreso institucional, sin roles ni acceso a información hasta que Administración asigne un rol.
- S2 — No reactivar cuentas deshabilitadas, asignar privilegios ni confiar en un correo no verificado. Manejar ingresos simultáneos sin duplicar cuentas.
- S3 — Mantener el comportamiento para cuentas existentes y aclarar al usuario cuándo su cuenta espera un rol.

## Tasks

- [ ] T1 (S1–S3) — Implementar el registro, los controles de acceso, los mensajes y las pruebas.

## Log

- L1 (2026-11-30) — Tras confirmar que Keycloak autentica pero Sílabos exige una cuenta propia, el usuario acepta crearla automáticamente sin rol hasta que Administración autorice el acceso: «ok, hagamoslo».
