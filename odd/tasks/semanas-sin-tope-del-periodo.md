# Semanas sin tope del período

Las semanas de las unidades dejan de estar atadas a las semanas del período: la tabla de cada unidad suma filas y la planificación suma unidades sin ese control, y la columna se titula «Semanas». Se cambia en la plantilla (plantilla oficial, fixtures y migración para producción). Rama: main, sin commits (el usuario hace sus commits). Pruebas: vitest en `apps/api`, `apps/web` y `packages/shared`.

## Specs

- S1 — Pedido (2026-12-01, textual): «ok, una cosa, quitemos el control de las semanas, o sea internamente debe ser una tabla que debe agregar mas filas o más tablas, pq entiendo que es una tabla repetible, porque noto que sale semanas 23, por eso».
- S2 — Respuesta (textual) a «¿Qué reglas de semanas quito?»: «Tope y suma de 23 (Recomendado)», cuya descripción era: ««Agregar semana» ya no se bloquea al llegar a 23 y para enviar ya no hace falta que las unidades sumen 23. Se mantiene que cada unidad tenga al menos una semana y que las horas cuadren con la asignatura.» Las reglas `semanas_maximas` y `semanas_unidades_incompletas` salen del campo `unidades`; quedan `unidades_sin_nombre`, `unidades_sin_semanas` y `horas_unidades_no_coinciden`. El catálogo de reglas no cambia.
- S3 — Respuesta (textual) a «¿cómo queda el título de la columna de semanas (en el formulario y en el documento)?»: «Solo «Semanas»», cuya descripción era: «Sin el número del período, para que no parezca un límite de filas.»
- S4 — Supuesto, como en cambios anteriores de la plantilla: producción recibe el cambio con una migración que conserva el orden de la definición (`definicion_plantilla` es `json`) y `plantilla_modificada_en`, y que solo cambia el encabezado si todavía es «Semanas (» + `semanas_periodo` + «)». Los valores guardados y las revisiones enviadas o aprobadas no se tocan.

## Tasks

- [x] T1 (S2, S3) — Plantilla oficial, fixtures, pruebas y documentación. Ruta: inline. Evidencia: RED/GREEN en `officialTemplate.test.ts`; sin commit.
- [x] T2 (S4) — Migración `20261201150000_semanas_sin_tope_del_periodo`, probada en una copia de la base local y del respaldo de producción. Ruta: inline. Sin commit.
- [x] T3 (S2–S4) — Base local migrada y comprobada en el navegador del docente. Ruta: inline.

## Log

- L1 (2026-12-01) — Pedido: ver S1. Antes, en la misma sesión, se agregó al formulario la columna numerada que sale del `contador` de la plantilla (`apps/web/src/lib/blocks/counterColumns.ts`).
- L2 (2026-12-01) — Respuestas del usuario: ver S2 y S3. Riesgo: item 1 (migración que reescribe la plantilla guardada); lleva verificación independiente.
- L3 (2026-12-01) — T1: `officialTemplate.json` sin las dos reglas y con el encabezado «Semanas»; `official-definition.json` regenerado (`official-sections.json` no cambia). Cuatro pruebas que asumían las cinco reglas pasan a las tres que quedan; la de «regla distinta del catálogo» agrega `semanas_maximas` desde el catálogo. Documentado en `docs/sistema.md` y en el punto 21 de `cambios-solicitados.md`.
- L4 (2026-12-01) — T2: probada en una copia del respaldo `produccion-2026-12-01-0800-antes-firma-biblioteca-sin-tabla.dump` (antes se aplicaron 130000 y 140000) y en una copia de la base local. Resultado: quedan las tres reglas; el encabezado dice «Semanas» con las mismas marcas; el resto de la definición y `value` mantienen su texto y orden; `plantilla_modificada_en` no cambia; correrla dos veces no cambia nada más. Reglas y diseño de `unidades` quedan iguales a la plantilla oficial. `props` ya era distinto antes y la migración no lo toca.
- L5 (2026-12-01) — T3: `prisma migrate deploy` en la base local, sin cambio en `plantilla_modificada_en`. En el navegador del docente: «Contenidos temáticos | Semanas | ACD…», filas 1, 2 y 3, «Agregar semana» activo y sin «23». Suites: API 2859, shared 173, web (sílabo y lib) 372, todo pasa; tsc y eslint limpios.
- L6 (2026-12-01) — Verificación independiente: S2, S3 y S4 pasan, sin bloqueos. En una copia de producción solo cambia `plantilla_silabo`; las otras 36 tablas quedan iguales por conteo y md5. `prisma migrate deploy` acepta la migración. `validateDraft` ya no bloquea 6 semanas contra un período de 4, y sigue bloqueando una unidad sin semanas y las horas que no cuadran. El Word/PDF imprime «Semanas». Avisos sin arreglar: el `mensaje_error` de la lista de semanas sigue diciendo «Las unidades suman más semanas que el período.», y solo aparece si un guardado directo a la API manda más de 52 semanas en una unidad. El fixture de pruebas `packages/shared/src/test/fixtures/template-definition.json` conserva el encabezado y las reglas viejas. Siguiente paso: el usuario revisa y hace los commits.
