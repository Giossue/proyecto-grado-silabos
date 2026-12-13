# Biblioteca: «Pendiente», «Revisado» y «Aprobado»

La lista y el detalle de revisiones de Biblioteca muestran solo tres estados, lo que le importa al bibliotecario, con una nota corta en «Revisado». Rama: main. Pruebas: vitest (`apps/api`, `apps/web`). Entrega: commits en main, sin subir.

## Specs

- S1 — Pedido (2026-12-13): «No, mejoremos eso, así se devuelva, debe salir como Pendiente, y no tiene sentido que al bibliotecario le salga borrador o reemplazada, el quiero saber que está pendiente y que está ya revisado, no debe salir nada en la tabla nada que no sea eso».
- S2 — Estados (L3, L5, L8): «A ver, siempre y cuando en ese momento pueda firmar debe salirle como pendiente, así de simple»; «AH no, pero falta el que es cuando ya todo está ok, debe ser otro estado diferente»; «Es que está demasiado la verdad, no comprendo lo de version nueva en coordinacion, no debería salir eso, sino lo de devuelto al docente aún, y lo de volvio a borrador igual, porque es cuando admin cambia el formulario o formato no? entonces en esos casos ya no le saldría al bibliotecario, porque es como un nuevo proceso». Por sílabo, con su último envío que llegó a Biblioteca:
  - sílabo `aprobado` → «Aprobado», sin nota;
  - Biblioteca puede firmarlo ahora → «Pendiente», sin nota;
  - sílabo en `borrador` o `sin_iniciar` → no sale en la lista ni en los conteos;
  - Biblioteca firmó y el sílabo sigue `en_revision` esperando la firma final del docente → «Revisado», nota «Falta la firma del docente»;
  - lo demás que llegó a Biblioteca (lo devolvió, o el docente ya lo reenvió y está en Coordinación) → «Revisado», nota «Devuelto al docente».
- S3 — Una fila por sílabo (supuesto anunciado al usuario): la lista de Biblioteca muestra cada sílabo una sola vez (su último envío a Biblioteca), sin filas viejas «reemplazadas».
- S4 — Toda la pantalla usa esos tres estados: la columna de estado, el filtro de estado, los tres indicadores de arriba («Pendiente», «Revisado», «Aprobado») y la etiqueta del detalle. En la lista, la nota de «Revisado» sale en un tooltip que se abre con el cursor o el teclado; en el detalle, en una línea gris bajo el título (L9: «mejor pongamos como un mensaje acá […] e igual acá para saber que mismo»). El detalle de un sílabo que no sale en la lista se abre sin etiqueta ni nota.
- S5 — Ayudas, guía de la pantalla y documentación al día.

## Tasks

- [x] T1 (S2–S5) — API (consultas de la lista, conteos, filtros, detalle, indicadores) y web (lista, filtros, tooltip, detalle, guía), con pruebas. Ruta: delegada (razón: contexto largo del padre; una sola unidad). Evidencia: L11. Commit: pendiente (lo hace el padre).

## Log

- L1 (2026-12-13) — El bibliotecario veía «Algoritmos y lógica de programación» como «Borrador» en su lista: la columna mostraba el estado del sílabo (`library/reviewQueries.ts`, `state` y `SHOWN_STATE`), y la lista tenía una fila por envío. El sílabo volvió a borrador por el cambio del Word en la prueba de extremo a extremo.
- L2 (2026-12-13) — Pedido del usuario (S1). Se le anunció la interpretación de S2–S4.
- L3 (2026-12-13) — Cambio del usuario (reemplaza S2): «A ver, siempre y cuando en ese momento pueda firmar debe salirle como pendiente, así de simple».
- L4 (2026-12-13) — Confirmación del usuario: «ok, como revisado» (lo que Biblioteca devolvió sin firmar sale «Revisado»). Orden: Coordinación aprueba → Biblioteca firma la bibliografía → el docente firma al final.
- L5 (2026-12-13) — Cambio del usuario: «AH no, pero falta el que es cuando ya todo está ok, debe ser otro estado diferente». Regla aplicada en el código: «Pendiente» si Biblioteca puede firmarlo ahora (`LIBRARY_PENDING_SQL` y sílabo `en_revision`), «Aprobado» si el sílabo está `aprobado`, «Revisado» en todo lo demás que le llegó; una fila por sílabo.
- L6 (2026-12-13) — Cambio del usuario: «Mejor creo que no aparezca en la tabla y ya, solo aprobado y pendiente, nada más», y enseguida «no no espera». En pausa: no se aplicó; el código queda con la regla de L5. S2–S4 se reescriben cuando el usuario confirme la regla final. T1 sigue abierta.
- L7 (2026-12-13) — Evidencia con la regla de L5: vitest `apps/api` 206 archivos / 3073 pruebas OK; vitest `apps/web` 239 / 1719 OK; vitest `packages/shared` 39 / 419 OK; `tsc` limpio en `apps/api` y `apps/web` (sin contar `.next/types/validator.ts`). Base local (solo lectura): «Algoritmos y lógica de programación» sale una vez, «Revisado». Falta afuera de lo permitido: `apps/api/src/server/dashboard/dashboard.ts` (`libraryMetrics`) sigue leyendo las claves viejas de `libraryReviewCounts`.
- L8 (2026-12-13) — Regla final del usuario: «Es que está demasiado la verdad, no comprendo lo de version nueva en coordinacion, no debería salir eso, sino lo de devuelto al docente aún, y lo de volvio a borrador igual, porque es cuando admin cambia el formulario o formato no? entonces en esos casos ya no le saldría al bibliotecario, porque es como un nuevo proceso».
- L9 (2026-12-13) — Antes, el usuario descartó la idea de L6 y pidió una nota en «Revisado», señalando la etiqueta de la lista y la del detalle: «mejor pongamos como un mensaje acá […] e igual acá para saber que mismo». La primera versión, con cuatro motivos largos, no le gustó: «No, está horribles». L8 la dejó en dos notas cortas.
- L10 (2026-12-13) — Qué cambió: `STATE_SQL` da `pendiente` (puede firmar: `LIBRARY_PENDING_SQL` y sílabo `en_revision`), `firmado` (sílabo `aprobado`, se muestra «Aprobado») o `atendido` («Revisado»). La lista del período actual y sus conteos dejan fuera `borrador` y `sin_iniciar` (`LIBRARY_HIDDEN_SYLLABUS_STATES`); el historial no cambia. `libraryNote` (en `packages/shared/src/lib/libraryStates.ts`) arma la nota con el estado, el estado del sílabo, la firma de Biblioteca y si hay una versión más nueva; la usan la lista (`library_note` en cada fila) y el detalle (`library_note`). Web: `LibraryStateBadge` (tooltip con `IconTooltip`, alcanzable con Tab), línea gris bajo el título del detalle, sin etiqueta para lo que no sale en la lista. `dashboard.ts`: indicadores «Pendiente», «Revisado», «Aprobado» con las mismas claves (se conservan los iconos). `LIBRARY_PENDING_SQL` y el resumen diario no cambian.
- L11 (2026-12-13) — Evidencia: vitest `apps/api` 206 archivos / 3077 pruebas OK; vitest `apps/web` 239 / 1723 OK; vitest `packages/shared` 39 / 423 OK; `tsc` sin errores en `apps/api` y en `apps/web` (sin contar `.next/types/validator.ts`). Base local, solo lectura, con la consulta generada desde el código: el período actual no tiene filas; sin la regla de borrador saldría «Algoritmos y lógica de programación» (`borrador`, `atendido`), así que la oculta esa regla.
