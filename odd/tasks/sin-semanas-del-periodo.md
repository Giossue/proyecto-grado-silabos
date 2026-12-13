# Sin semanas del periodo

El periodo lectivo deja de tener semanas: ni el aviso en la ventana, ni el tope de 52, ni la columna guardada, ni el dato «Semanas de clase del período» de la plantilla, el sílabo y el asistente. Rama: main (sin push). Pruebas: vitest en `apps/api`, `apps/web` y `packages/shared`; migración probada en una base nueva y en una copia de la local.

## Specs

- S1 — Pedido (2026-12-13, textual): «podemos quitar eso? ya no lo quiero, o sea lo de las semanas y demás», sobre el aviso «Serían 3 semanas de clase entre las fechas» de la ventana «Periodo lectivo».
- S2 — Alcance elegido (textual): «si, si solo es por las semanas ya no importa, quitalo nomás o sea la 2». La opción 2 era: «Todo: además quito la columna `cantidad_semanas_lectivas` y el dato de la plantilla. Eso lleva una migración, con respaldo en producción.»
- S3 — Se va el aviso «Serían N semanas de clase entre las fechas» y el tope «El período no puede superar 52 semanas calendario», en la ventana y en la API.
- S4 — Se va `periodos_academicos.cantidad_semanas_lectivas` (base, Prisma, API, `teaching_weeks` de los periodos y su validación).
- S5 — Se va el dato `teaching_weeks` / «Semanas de clase del período» (`semanas_periodo`) del contexto del sílabo, del asistente, de la ficha de identificación, de los avisos de reapertura y de la plantilla (oficial, fixtures, esquema, catálogo de reglas). Las reglas `semanas_maximas` y `semanas_unidades_incompletas` del catálogo dependen de ese dato y salen con él (supuesto: ya habían salido de la plantilla el 2026-12-01).
- S6 — La plantilla guardada y producción reciben el cambio con migración que conserva el orden de la definición (`definicion_plantilla` es `json`) y `plantilla_modificada_en`; los valores y revisiones ya enviados o aprobados no se tocan (supuesto, igual que en `semanas-sin-tope-del-periodo`).
- S7 — Documentación al día: `docs/sistema.md` y el manual técnico. Producción solo con confirmación del usuario, respaldo y ensayo (memoria `migraciones-en-produccion`).

## Tasks

- [x] T1 (S3, S4) — Base, API y web de los periodos: migración, Prisma, validación, ventana, tipos. Ruta: inline. Commit 6400418.
- [x] T2 (S5) — Contexto del sílabo, asistente, ficha de identificación y avisos de reapertura. Ruta: inline. Commit 6400418.
- [x] T3 (S5, S6) — Plantilla: oficial, fixtures, esquema, catálogo y migración de la plantilla guardada. Ruta: inline. Commit 6400418 y corrección del esquema en el commit siguiente.
- [x] T4 (S7) — Documentación: `docs/sistema.md`; los dos manuales no mencionaban las semanas. Ruta: inline. Commit 6400418.
- [x] T5 (S2–S7) — Base local migrada, comprobación en el navegador de Admin y verificación independiente (Risk: item 1). Ruta: verificador independiente. Sin bloqueos.

## Log

- L1 (2026-12-13) — «podemos quitar eso? ya no lo quiero, o sea lo de las semanas y demás». Contexto: la ventana «Periodo lectivo» mostraba «Serían 3 semanas de clase entre las fechas» (1 al 17 de dic de 2026); la cuenta es de semanas de calendario (lunes a domingo) que toca el periodo.
- L2 (2026-12-13) — Verificado antes de decidir: la hoja del sílabo guardada ya no usa `semanas_periodo`; el dato seguía en la base (`cantidad_semanas_lectivas`) y en la plantilla como variable disponible. El usuario eligió la opción 2 (S2).
- L3 (2026-12-13) — Implementación en línea. RED/GREEN: las pruebas que fijaban las semanas (ventana, API, catálogo, goldens) se reescribieron y pasan: API 3033, shared 419, web 1726; tsc y eslint limpios. Los goldens `template-golden.json` y `draft-golden.json` se limpiaron con una transformación estructural (conserva el escape tipo PHP de los JSON incrustados) y se regeneraron 13 hashes en `templateDraftStyles.test.ts.snap`. Riesgo: item 1 (quita una columna y reescribe la plantilla guardada).
- L4 (2026-12-13) — Migración `20261213150000_sin_semanas_del_periodo` probada en una base nueva (54 migraciones, `migrate diff` vacío) y en una copia de la base local: solo sale la variable, el orden del resto y `plantilla_modificada_en` no cambian, y con una referencia suelta a `semanas_periodo` se deshace entera. Aplicada en local con respaldo `~/respaldos/silabos/local-2026-12-13-antes-sin-semanas.dump`; proceso de fondo reconstruido y reiniciado. En el navegador de Admin la ventana «Periodo lectivo» no menciona semanas.
- L5 (2026-12-13) — Verificación independiente: sin bloqueos; S1–S7 cumplidos. Advertencia atendida: `plantilla.schema.json` seguía anunciando los nombres de las dos reglas quitadas (corregido). Advertencias dejadas: el mensaje legible de la migración se ve como «transacción abortada» bajo `prisma migrate deploy` por el BEGIN/COMMIT explícito (igual que las migraciones anteriores); `block-golden.json`, `html-golden.json` y los fixtures de `packages/shared` conservan `semanas_periodo` como entrada de motor, a propósito; un cliente viejo que mande `teaching_weeks` recibe éxito y se ignora.
- L6 (2026-12-13) — Pendiente, con visto bueno del usuario: producción (respaldo, ensayo, `migrate deploy` de 120000, 130000, 140000 y 150000, reiniciar el proceso de fondo, `documents:index`).
