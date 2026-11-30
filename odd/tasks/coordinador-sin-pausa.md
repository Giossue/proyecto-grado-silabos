# Coordinación sin pausa del proceso de sílabos

Quitar la pausa por carrera: Coordinación edita con el proceso abierto, con aviso cuando afecte sílabos. La pausa de Administración no cambia.
Rama: main. Pruebas: vitest en `shared`, `api` y `web`.

## Specs

- S1 — Se quita la pausa de Coordinación (botón, ruta de la API y textos). La pausa institucional de Administración (`convocatorias_universidad`) se mantiene. El aviso «En pausa» (`PauseBlockZone`) sigue para ella.
- S2 — Coordinación edita el proyecto de carrera y la malla con el proceso abierto, sin pausar. Si el cambio afecta sílabos, un aviso pide confirmar y los afectados se actualizan al momento (reutilizar la guarda que ya usan las ediciones de Administración).
- S3 — Migración: `convocatorias_carreras` deja de admitir `pausado` en el `CHECK` de `estado_convocatoria_carrera` y en el de `estado_previo_cierre_convocatoria_carrera`. Si alguna fila lo tiene, aborta sin cambiar nada; las carreras pausadas se reanudan antes desde el sistema, para que sus cambios lleguen a los sílabos. No se borran tablas ni columnas.
- S4 — Revisar y resolver (supuestos del agente): un docente que está escribiendo no pierde su trabajo; no puede quedar un campo «Sin definir» con el proceso abierto; el aviso dice qué pasa con los sílabos enviados o aprobados.
- S5 — Primero en local. Producción no se toca sin avisar antes. Actualizar `AGENTS.md` (restricciones de producto), `docs/sistema.md` y las guías en pantalla.

## Tasks

- [x] T1 (S1, S2, S4) — API y `shared` con sus pruebas. Commit 1be706d.
- [x] T2 (S1, S2, S4) — web con sus pruebas, guías y documentación (S5). Commit 1be706d.
- [x] T3 (S3) — reanudar las carreras pausadas en local, migración probada sobre una copia. Commit siguiente al de T1 y T2: «feat(base): las carreras ya no admiten el estado pausado».
- [x] T4 — verificación independiente (migración y contrato de la API) y comprobación en pantalla.

## Log

- L1 (2026-11-29) — «Sabes que quisiera... quitar lo de la pausa para el proceso de silabos para coordinador, qué podríamos hacer?»
- L2 (2026-11-29) — Se recomendó que Coordinación edite sin pausar, con aviso cuando afecte sílabos. Preguntas del usuario: «ok, y una cosa más, se irá alguna tabla de la bd?», «Cómo que no? pero si coordinador no usará una tabla o columna para pausar para su carrera?», «ok, entonces esa se borraria o que?», «a ver, sino se usa toca borrar, a eso voy».
- L3 (2026-11-29) — Se acordó S1–S3 y S5. Respuesta: «ok, vamos a ello, pero primero un compact». Todavía no se ha tocado código. Solo `convocations.ts` (`pauseConvocationFor`, llamado desde el controlador de Coordinación) pone la carrera en `pausado`. `CHECK` actuales en `20261126030000_valores_estado_y_modalidad`: estado `preparacion|abierto|pausado|cerrado`; estado previo al cierre `abierto|pausado`.
- L4 (2026-11-29) — El usuario reenvió este documento: «esto tienes que hacer por si acaso».
- L5 (2026-11-29) — T3 (parte local, antes de quitar «Reanudar»): se reanudaron desde el sistema Administración y Coordinación de Software. Para poder reanudar hubo que apagar «genera sílabo» en la materia de prueba «Ejemplo malla 2» (45454, sin proyecto de carrera); su sílabo estaba sin iniciar y sin revisiones. Pendiente volver a encenderlo con el código nuevo. Resultado: carrera y Administración `abierto`, 12 sílabos.
- L6 (2026-11-29) — T1 hecho (inline). Reglas: Coordinación y Administración editan malla y proyecto de carrera salvo con la pausa de Administración o el proceso finalizado; retirar un docente de la carrera sigue la misma regla (antes exigía pausar). Sustituyen a «Reanudar»: al guardar el proyecto de carrera o encender «genera sílabo» se crean los sílabos que faltan, y reanudar desde Administración también (cubre paralelos creados durante su pausa). Con el proceso abierto, un sílabo solo se crea si la materia tiene completo su proyecto de carrera, y no se puede dejar «Sin definir» un campo de una materia con sílabos. Quitadas las rutas `pausar` y `reanudar` de Coordinación (224 rutas), `paused_by`, `can_resume` e `institutional_pause` del bloqueo de carrera. RED observado (40 pruebas y 2 de reanudación). Verificado: API 2752, `shared` 166, `tsc` 0; ESLint sin errores en los archivos tocados.
- L7 (2026-11-29) — T2 hecho (inline). Web sin «Pausar» ni «Reanudar» en Coordinación; avisos y guías hablan solo de la pausa de Administración. Docente: ante un conflicto de versión, si el cambio no tocó los campos sin guardar, se toma la versión nueva y se reintenta una vez; si los tocó, queda «Recargar borrador» (RED observado). `AGENTS.md`, `README.md` y `docs/sistema.md` actualizados. Se quitó la parte de pausa de `tests/e2e/coordination.spec.ts` (no ejecutada; ese archivo ya usaba textos antiguos). Verificado: web 1445 + 4 omitidas, API 2752, `shared` 166, `tsc` 0, ESLint web sin errores.
- L8 (2026-11-29) — T3 hecho: migración `20261129020000_carrera_sin_pausa`. En copias: limpia aplica con datos idénticos y rechaza `pausado`; con pausa actual o previa al cierre aborta sin cambiar datos ni `CHECK`. Aplicada en local con `prisma migrate deploy` tras el respaldo `silabos-local-antes-sin-pausa-20261129-232505.dump`. Producción sin tocar: antes de redesplegar, comprobar que no haya carreras en pausa (reanudarlas con la versión actual) y respaldar.
- L9 (2026-11-29) — Mientras se trabajaba, alguien (no el agente) preparó con `git add` 91 archivos de esta tarea.
- L10 (2026-11-29) — T4. Verificación independiente (con PostgreSQL real sobre copias): S1, S2, S3 y S5 cumplen; S4 falló con dos bloqueantes en la pantalla del docente (el envío salía antes de guardarse el reintento; escribir durante un guardado provocaba «Recargar borrador»). Una corrección (RED observado, 3 pruebas) y recomprobación: ya no se reproducen. En la misma corrección, `keepDecided` compara qué campos quedan pendientes, no cuántos. En pantalla: «Revisión» sin botón de pausa y «Malla» editable con el proceso abierto. «Ejemplo malla 2» vuelve a generar sílabo; no tiene sílabo porque su proyecto de carrera está vacío. Verificado: API 2753, web 1447 + 4 omitidas, `shared` 166, `tsc` 0.
- L11 (2026-11-29) — Pendiente de decisión del usuario: si el cambio de Coordinación llega mientras el docente envía, hoy se guarda lo suyo y el envío (con firma) continúa con la versión nueva sin volver a preguntar.
- L12 (2026-11-29) — Avisos del verificador sin tratar: la reapertura por prórroga y `regenerate` crean sílabos sin exigir proyecto de carrera completo (código anterior); si un docente inactivo se reactiva o una malla cerrada se reabre, el sílabo faltante se crea al volver a guardar el proyecto; un proceso finalizado con estado previo `pausado` haría abortar la migración y solo se reanuda reabriéndolo con prórroga.
