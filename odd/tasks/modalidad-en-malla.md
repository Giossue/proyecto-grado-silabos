# Modalidad en la malla

La modalidad deja de ser un dato de la carrera y pasa a cada malla, porque una carrera puede tener varias.
Rama: main. Pruebas: vitest en `shared`, `api` y `web`.

## Specs

- S1 — Columna `mallas.modalidad_malla` `varchar(20)` obligatoria con `CHECK` (`presencial`, `hibrida`, `en_linea`), sin ENUM ni tabla aparte. La migración copia a cada malla la modalidad de su carrera, aborta si alguna queda sin ella y borra `carreras.modalidad_carrera`.
- S2 — La modalidad se elige al crear la malla y se puede cambiar al editarla. Al cambiarla, los sílabos en curso se actualizan como hoy cuando cambia la de la carrera (con el mismo aviso de confirmación).
- S3 — Se quita la modalidad del formulario, la tabla, el Excel y la API de carreras.
- S4 — La asignatura sin modalidad propia (`modalidad_asignatura`, que no cambia) hereda la de su malla en pantallas y sílabos.
- S5 — Producción: revisar, aplicar y dejar funcionando («ok, hagamoslo y revisa y asi mismo arregla en produccion»). Las migraciones no corren solas; antes de aplicar hay que respaldar la base.

## Tasks

- [x] T1 (S1) — en línea: migración y esquema Prisma.
- [x] T2 (S2–S4) — en línea: `shared` y API con sus pruebas.
- [x] T3 (S2–S4) — en línea: web con sus pruebas y `docs/sistema.md`.
- [x] T4 (S1–S4) — verificación: suites, migración sobre una copia, pantalla local y revisión independiente.
- [ ] T5 (S5) — producción: respaldo, commit, push, migración y comprobación.

## Log

- L1 (2026-11-29) — «me recomendaron dentro de la tabla de mallas la modalidad, porque como digo, que pasa si una carrera tiene varias mallas?» / «Hazlo, pero antes, cómo lo harías? como una tabla aparte? o como atributo tipo ENUM en la tabla de mallas?»
- L2 (2026-11-29) — Se propuso S1–S4 y que en producción las carreras sin mallas pierden su modalidad. Respuesta: «ok, hagamoslo y revisa y asi mismo arregla en produccion».
- L3 (2026-11-29) — Evidencia: RED de 4 pruebas de malla y 4 del diálogo antes de implementar. `shared` 167, `api` 2759, `web` 1405 pruebas pasan; `tsc` sin errores. Sobre una copia de la base local: la migración copia la modalidad; con una carrera sin modalidad, `prisma migrate deploy` falla y no deja la columna nueva; el `CHECK` rechaza otros valores; `migrate diff` solo muestra el índice parcial `mensajes_ia_pedido_abierto_unica`, ajeno. En pantalla local: tabla de carreras sin modalidad, crear malla (obligatoria), cambiarla por la API real y crear carrera sin modalidad. El selector de mallas se ensanchó porque cortaba el texto.
- L4 (2026-11-29) — Revisión independiente: S1–S4 aprobados, sin bloqueos. Corregido lo señalado: transacción explícita en la migración, texto de `docs/sistema.md` y la prueba e2e de administración (no se ejecutó la suite e2e; ya fallaba antes por `#catalog-cycle-count`). Final: `shared` 167, `api` 2759, `web` 1405 pruebas pasan y `tsc` sin errores. Siguiente: T5.
- L5 (2026-11-29) — Producción: antes había 3 carreras, todas `presencial` (`PRUEBA-001`, `1017-5-650613A01-1461`, `1017-5-650613A01-1462`), y 0 mallas, asignaturas y sílabos. Respaldo completo en `~/.local/share/silabos-respaldos/silabos-prod-antes-modalidad-20261129-193725.dump`. Commit `8529d55` en `origin/main` y `20261129010000_modalidad_en_mallas` aplicada con `prisma migrate deploy`; comprobado en solo lectura: `mallas.modalidad_malla` obligatoria con su `CHECK` y sin `carreras.modalidad_carrera`. T5 queda pendiente del redespliegue en Dokploy y de comprobar la pantalla.
