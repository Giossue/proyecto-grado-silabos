# Fechas al firmar

Objetivo: las tres fechas del sílabo (entrega, revisión y verificación) se eligen en la ventana de firma de cada rol, con cualquier día del periodo, y la «Fecha de entrega» sale del formulario del docente. Rama: main (el usuario decide commit y push). Pruebas: vitest (`apps/api`, `apps/web`).

## Specs

- S1 — Pedido del usuario, textual (2026-12-20): «la fecha sale dentro del formulario, pero creo que mejor todos los usuarios deban tener así, cuando van a firmar, de esa manera lo quitamos del formulario, porque según me comentaron los pares, los usuarios deberían poder elegir cualquier fecha, siempre y cuando no se pase DE LAS FECHAS DEL PERIODO actual».
- S2 — Docente («Firmar y finalizar»), Coordinación («Firmar y aprobar» y «Aprobar») y Biblioteca («Firmar bibliografía») piden una fecha obligatoria arriba del archivo de firma: «Fecha de entrega», «Fecha de revisión» y «Fecha de verificación».
- S3 — Decisión del usuario: la fecha sale puesta con hoy si hoy cae dentro del periodo (si no, vacía) y se puede cambiar a cualquier día del periodo. Los tres roles la eligen.
- S4 — El servidor rechaza (422) una fecha que no sea un día del calendario o que caiga antes del inicio o después del fin del periodo académico del sílabo (`periodos_academicos.fecha_inicio_periodo` y `fecha_fin_periodo`).
- S5 — La pregunta «Fecha de entrega» se quita del formulario del docente (sección «12. Revisión y aprobación»), en la plantilla guardada y en la oficial. Lo ya respondido no se borra.
- S6 — El documento imprime cada fecha elegida (`DD-MM-AAAA`). Cada fecha (y el nombre de quien la firma) sale solo cuando su rol ya actuó: antes de que el docente firme no sale la de entrega, antes de que Biblioteca verifique no salen su nombre ni la de verificación (pedido del usuario, 2026-12-20). Lo firmado antes de las fechas elegidas conserva la del sistema.
- S7 — Base de datos: `firmas_silabo.fecha_firma` (la del docente; las tablas de revisión son de solo agregar, no admiten un UPDATE) y `envios_biblioteca.fecha_verificacion` (`date`, vacías). Coordinación sigue en `aprobaciones_silabo.fecha_revision`. Lo ya firmado no cambia.
- S8 — Docs, guías y ayuda de pantalla al día, cortas.

## Tasks

- [x] T1 (S7) — migración `20261220150000_fechas_al_firmar` y esquema de Prisma; aplicada en local. Sin commit.
- [x] T2 (S4) — `signingDate.ts`; `period_dates` en los tres detalles.  Sin commit. — validación de la fecha contra el periodo y fechas del periodo en los detalles (docente, Coordinación, Biblioteca).
- [x] T3 (S2, S4, S6) — Coordinación: valida contra el periodo.
- [x] T4 (S2, S4, S6, S7) — Biblioteca: recibe, valida y guarda la fecha de verificación.
- [x] T5 (S2, S4, S6, S7) — Docente: recibe, valida y guarda la fecha de entrega al firmar y finalizar.
- [x] T6 (en la migración) (S5) — quitar la pregunta de la plantilla guardada y de la oficial.
- [x] T7 (S2, S3) — web: campo de fecha común y las tres ventanas.
- [ ] T8 (S8) — docs, guías y ayuda hechas; falta la revisión independiente antes de subir.

## Log

- L1 (2026-12-20) — pedido original: ver S1. Decisiones: fecha puesta con hoy, y los tres roles (docente, Coordinación y Biblioteca) la eligen.
- L2 (2026-12-20) — evidencia: `vitest` de `apps/api` (3223) y `apps/web` (1827+) en verde y `tsc` limpio; migración ensayada con ROLLBACK y aplicada en local (la plantilla pasa de 12 a 11 secciones). No probado en el navegador (el usuario lo revisa). La fecha de entrega se guarda con la firma final del docente porque el docente solo firma al final; «Enviar» sigue sin firma ni fecha.
- L3 (2026-12-20) — corrección: el documento imprimía «Fecha de entrega» antes de que el docente firmara y «Fecha de verificación» (con el nombre del coordinador) antes de que Biblioteca verificara. Ahora cada fecha sale solo tras la firma de su rol (`signedDocumentVariables`); pruebas en `chosenDates.test.ts`.
