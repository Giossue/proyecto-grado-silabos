# Apertura del proceso solo por Administración

Objetivo: Coordinación ya no abre el proceso de sílabos de su carrera; cada carrera queda abierta cuando Administración abre el proceso. Rama: main (el usuario decide commit y push). Pruebas: vitest (`apps/api`, `apps/web`).

## Specs

- S1 — Pedido del usuario, textual: «sí, quitemos eso para coordinador» (respuesta a «¿Quieres que cada carrera se abra sola cuando Administración abre el período y quitar el botón del coordinador?»).
- S2 — Al abrir Administración el proceso de un período, cada carrera activa queda con su proceso de carrera `abierto` (`convocatorias_carreras`), se generan los sílabos que ya se pueden generar (como hoy al abrir Coordinación: `generateConvocation` con `skipIncomplete`) y sus docentes reciben el aviso `convocatoria.abierta`. Una carrera sin malla, materias, paralelos o docentes también queda abierta: sus sílabos se crean después por los caminos que ya existen (asignar docente, paralelo nuevo, materia que genera sílabo, guardar proyecto de carrera).
- S3 — Una carrera creada o activada mientras hay un proceso abierto o pausado también queda con su proceso de carrera (abierto) y se le generan los sílabos que se puedan.
- S4 — Se quita la apertura de Coordinación: botón y diálogo «Abrir proceso de sílabos de la carrera», `POST coordination/convocations` (y su código), el paso «convocation» de la lista de Coordinación, sus pistas y textos («Aún no abre…», «Sin abrir», «Cuando Coordinación lo abra…», «Carreras sin abrir»). La lista de Coordinación muestra «Pendientes» cuando el proceso está abierto y «Antes de empezar» cuando no.
- S5 — Lo que bloqueaba abrir la carrera ya no bloquea. Falta de logo de la facultad pasa a aviso de Administración al abrir el proceso (junto a los avisos actuales).
- S6 — Pausar, reanudar, prorrogar y finalizar siguen igual y aplican a todas las carreras abiertas.
- S7 — Migración: para el proceso institucional abierto o pausado, cada carrera activa sin fila queda con su proceso de carrera `abierto` (en producción solo falta Tecnologías de la Información, sin materias ni paralelos).
- S8 — Docs (`docs/sistema.md`), guías (`screenTours.ts`) y ayuda de pantalla (`screenHelpCatalog.json`) dicen que Administración abre el proceso y que Coordinación prepara la carrera antes o durante.

## Tasks

- [x] T1 (escritor; motivo: respaldo de contexto del padre) — S2–S8 completo (API, web, migración, docs). Sin commit (lo decide el usuario).
- [x] T2 (verificador independiente; motivo: ítem de riesgo 1, migración de datos) — S2–S8 PASS, sin bloqueos.
- [x] T3 (padre, con confirmación) — respaldo, ensayo y `migrate deploy` en producción.

## Log

- L1 (2026-12-02) — Pedido: «sí, quitemos eso para coordinador». Antes: «entiendo que el coordinador ya no sería necesario iniciar lo de el periodo o proceso verdad?» / «el admin si, dije coordinador».
- L2 (2026-12-02) — Mapa: hoy `createProcessFor` (`processes.ts`) solo inserta en `convocatorias_universidad`; la única inserción en `convocatorias_carreras` es la de Coordinación (`convocationWriteStore.ts` `createConvocation`, `convocationWrites.ts` `openConvocation`). Todo camino perezoso de sílabos exige fila de carrera `abierto`. Producción: SOFTWARE abierta; TECNOLOGÍAS DE LA INFORMACIÓN sin fila, 0 materias.
- L3 (2026-12-02) — T1 hecho. `openActiveCareers`/`openCareerInProgressProcess` (`convocationWrites.ts`, store `careerOpeningOn`) crean la fila `abierto`, generan con `completeProfilesOnly`+`skipIncomplete`+`allowEmpty` (sin el bloqueo del proyecto de carrera, solo se crean los sílabos con ficha completa; el resto llega por `generateCompleted`) y avisan `convocatoria.abierta`; con proceso en pausa solo crean la fila. Lo usan `createProcessFor` (`ProcessTx.openCareers`), alta y reactivación de carrera y su importación (`openCareerInProcess`). Quitados `POST coordination/convocations` (responde 405), bloqueos de apertura, paso «convocation», `can_open`, `career_pending` y la métrica «Carreras sin abrir»; aviso de logo de facultad en «Antes de empezar» de Administración; `started` en el resumen decide «Pendientes». Migración `20261202180000_abrir_carreras_por_administracion` aplicada en local (Ejemplo quedó `abierto`; segunda corrida `INSERT 0 0`). RED: 23 pruebas de las reglas fallan contra la base. API: tsc 0, vitest 3071/3071. Web: vitest 1697/1697, eslint limpio; tsc falla solo en `apps/web/src/app/(shell)/biblioteca/revisiones/LibraryReviewsPage.test.tsx:63` (fixture con `career_pending`, fuera de las superficies del escritor).
- L4 (2026-12-02) — Verificador: S2–S8 PASS contra copias de la base local (abrir, igual que la base anterior en sílabos y correos; pausa/reanudar/prórroga/cierre iguales; migración idempotente, solo agrega filas). Avisos: carrera activada justo mientras otro abre el proceso puede quedar sin fila (carrera de milisegundos); el aviso de logo mira solo la base, no el archivo; filas viejas en `preparacion` no se tocan (producción no tiene). Padre: arreglada la fixture de `LibraryReviewsPage.test.tsx` y quitado `convocationSchema` sin uso.
- L5 (2026-12-02) — Usuario: «sí, hazlo y pushea todo». Respaldo `~/respaldos/silabos/produccion-2026-12-02-1425-antes-apertura-y-comentarios-2.dump`; ensayo en copia de producción OK; `migrate deploy` en 187.127.6.234:8004 aplicó `20261202180000` y `20261202190000`. psql: SOFTWARE y TECNOLOGÍAS DE LA INFORMACIÓN `abierto`.
