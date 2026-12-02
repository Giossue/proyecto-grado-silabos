# Respuesta con círculos en las tablas

Una opción de la plantilla elige cómo se marca en el formulario una opción que el diseño reparte en columnas (`campo` + `opcion`): con la marca de la plantilla (X) o con un círculo de opción, como un grupo de radio. El documento sigue imprimiendo la marca. Rama: main; el usuario decide commit y push. Pruebas: vitest en `apps/web`, `apps/api` y `packages/shared`.

## Specs

- S1 — Pedido (2026-12-01, textual): «ok, ahora un problema en las celdas, en este caso toca ser como un select con multiples opciones [imagen de una lista de opciones con círculos: Never, Less than once a month, Monthly (marcada), Weekly, Daily], pero acá, entonces sería cuestión de acomodar el tipo en la plantilla, solo eso». Aclaración (textual): «Si, me refería a eso la 9». Decisión (2026-12-02, textual): «Pues sería un tipo de manera de responder, toca añaidrlo».
- S2 — Comportamiento:
  - Un campo `opciones` tiene una propiedad nueva, opcional, que dice cómo se responde en el formulario cuando el diseño lo reparte en celdas de opción. Hay dos valores: la marca (lo de hoy, por omisión) y el círculo.
  - Con el círculo, cada celda de opción de la fila muestra un círculo de radio: lleno el elegido, vacío los demás, uno solo por fila. Con el teclado se mueve con las flechas, como un grupo de radio.
  - Se puede dejar sin elegir, igual que hoy con la marca: pulsar el círculo elegido lo borra.
  - El documento (vista previa, Word y PDF) sigue imprimiendo la marca de la plantilla.
- S3 — La plantilla oficial pone el círculo en el nivel del punto 9 (`contribucion_perfil`, campo `nivel`). Las plantillas guardadas (local y producción) lo reciben desde Admin con la pestaña «Código», sin migración. En local se aplica así como comprobación.
- S4 — La propiedad se lee, se valida y se exporta en las dos formas cortas, en el esquema JSON y en los tipos compartidos, y se documenta en el catálogo de tipos de `docs/sistema.md`.

## Tasks

- [x] T1 (S2–S4) — Propiedad, formulario, plantilla oficial y fixtures, pruebas. Ruta: delegada (trabajo paralelo con otros dos, superficies separadas).
- [ ] T2 (S3) — Aplicarla en la plantilla local desde «Código» y comprobar en el navegador del docente. Ruta: inline.

## Log

- L1 (2026-12-01/02) — Pedido: ver S1. El punto 9 ya usa columnas por opción con marca X desde el diseño (`apps/web/src/lib/blocks/layoutColumns.ts`, `BlockForm.tsx`).
- L2 (2026-12-02) — T1, escritor delegado. Propiedad `mostrar_como` en `opciones` y `sí/no`, valores `marca` (por omisión, no se escribe) y `círculo`; interno `display` con los mismos valores, como `display` de las respuestas (`lista`/`desplegable`, `mostrar_como` en el JSON). Se lee y se escribe en las dos formas cortas y en la forma completa; otro valor da «…nivel.mostrar_como: use «marca» o «círculo».» (`…display:` en la forma completa); en un `texto` es clave desconocida. Formulario: con `círculo` cada celda de opción es un botón `role="radio"` con `aria-checked`, `aria-label` «<opción>, <fila>», un círculo visible lleno en la elegida y tabulación itinerante por fila (la elegida o, sin elegir, la primera); flechas eligen la anterior o la siguiente de la fila y vuelven al otro extremo; clic o espacio eligen, pulsar la elegida la borra (`null`). No se usa `role="radiogroup"` porque no puede envolver celdas; radios nativos no permiten dejar sin elegir. Con `marca` todo sigue igual. El documento imprime la marca. Plantilla oficial: `contribucion_perfil.nivel` con `"mostrar_como": "círculo"`; `official-definition.json` regenerado con un script fuera del repositorio (una sola línea nueva). RED: prueba de forma corta (clave desconocida), cinco pruebas del punto 9 en `ContributionBlockForm.test.tsx`, prueba de fixture oficial. GREEN: `packages/shared` 181/181; `apps/web` syllabus, lib y app 796 pasan (falla solo `src/lib/templateSchema.test.ts`, sin crear aún, de otro escritor); `apps/api` 2905 pasan, 7 fallan en `templateProvisioner`, `template-provision.repository` y `templateDrafts`, del escritor del guardado (siguen igual sin la línea de la plantilla oficial). Archivos: `packages/shared/src/lib/blocks/types.ts`, `apps/api/src/server/configuration/{blockDefinition.ts,templateShortForm.ts,plantilla.schema.json,officialTemplate.json,__fixtures__/official-definition.json,templateShortForm.test.ts,officialTemplate.test.ts}`, `apps/api/src/server/ai/templateKnowledge.json`, `apps/web/src/components/domain/syllabus/{BlockForm.tsx,ContributionBlockForm.test.tsx}`. Pendiente del padre: textos de `docs/sistema.md` y `cambios-solicitados.md`; T1 se marca al aplicarlos.
- L3 (2026-12-02) — Textos agregados en `docs/sistema.md` (catálogo de tipos) y en el punto 26 de `cambios-solicitados.md`. T1 hecha. Siguiente: T2, después de la comprobación conjunta de esta ronda.
