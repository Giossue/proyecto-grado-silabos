# El nombre del campo siempre se ve

Se quita la opción de ocultar el nombre de un campo (y la lista de nombres ocultos de la plantilla) y la regla de no repetir el título de la sección. Rama: main. Pruebas: vitest (`apps/api`, `apps/web`). Entrega: un commit en main, sin subir.

## Specs

- S1 — Pedido (2026-12-13): «podemos hacer que no salga en el documento y ya? para quitar esa opción»; con la propuesta aceptada: «con tu propuesta, quita lo que cuando es identico al titulo no se vea». La propuesta: se quita la opción de ocultar el nombre y la lista de nombres ocultos de la plantilla; en el formulario del docente el nombre del campo siempre se ve; el ícono de «Guardado» queda siempre junto al nombre.
- S2 — El nombre del campo se ve siempre en el formulario del docente, también en la vista armada de Biblioteca/respaldo (`SyllabusDocumentPreview`) y en cualquier otra vista que hoy use `labelShown`, aun si es idéntico al título de la sección. Solo se omite si el nombre está vacío. El Word y el PDF no cambian: el sistema nunca imprime el nombre de un campo, solo lo que Administración escribió en el Word.
- S3 — Se deja de leer y de escribir `label_in_document` / `hidden_labels` / `etiqueta_en_documento`: en la plantilla (`officialTemplate`, `templateDraft`, `templatePresentation`, `templateReads`, `templateSpanish`, el esquema JSON), en las instantáneas (`snapshotDocuments`, `syllabusSnapshot`) y en la web (tipos, borrador, vistas). Lo ya guardado (la definición de la plantilla con `hidden_labels`, instantáneas de revisiones con `label_in_document`) se ignora al leer: no se migra ni se borra, y no debe romper la lectura ni la validación.
- S4 — Documentación al día.

## Tasks

- [x] T1 (S2–S4) — Escritor delegado (razón: contexto largo del padre). Pruebas primero. Verificado: ver L3. Commit: pendiente (lo hace el padre).

## Log

- L1 (2026-12-13) — Se vio que en la sección 9 el nombre de la tabla no sale y el ícono de «Guardado» queda debajo; viene de `hidden_labels` de la plantilla oficial sembrada (7 campos), que no coincide con el formulario (que no oculta nada).
- L2 (2026-12-13) — Pedido del usuario (S1). Producción queda para después (migraciones y limpieza).
- L3 (2026-12-13) — T1 hecha por el escritor (S2, S3, S4). Web: `labelShown(field)` es verdadero si el nombre no está vacío; se quitó `label_in_document` de tipos, borrador, hook (`setFieldLabelVisible`), ayudante de pruebas y vistas. API: se dejó de leer y escribir `label_in_document` / `hidden_labels` / `etiqueta_en_documento` (plantilla oficial y su JSON, borrador, presentación, lecturas, español, instantáneas); el esquema `plantilla.schema.json` sigue aceptando `etiqueta_en_documento` y lo ignora; guardar desde el formulario visual quita `hidden_labels` de la definición guardada (`withoutHiddenLabels`, como `withoutFieldLimits`); los datos ya guardados no se migran. Pruebas nuevas: `syllabusForm.test.ts` (2), `TeacherFormLabels.test.tsx` (nombre igual al título y `label_in_document` guardado se ven; ícono de guardado junto al nombre; campo sin nombre toma el título), `SyllabusDocumentPreview.test.tsx`, `templateDraftState.test.ts` (el guardado no emite la marca), `officialTemplate.test.ts` (sin etiquetas ocultas), `templateShortForm.test.ts`, `templateReads.test.ts` y `syllabusSnapshot.test.ts` (definición con `hidden_labels` e instantánea con `label_in_document: false` se leen y el nombre se ve). Resultados: api `tsc` sin errores, `vitest` 206 archivos / 3074 pruebas pasan; web `tsc` solo errores de `.next/types/validator.ts`, `vitest` 240 archivos / 1726 pruebas pasan; la base local aún tiene `hidden_labels` en la plantilla (no se tocó).
