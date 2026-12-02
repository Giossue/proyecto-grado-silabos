# Comentarios de Coordinación sobre el sílabo

Objetivo: al solicitar corrección, Coordinación señala partes del sílabo y deja comentarios anclados a cada campo, como en Google Docs o Word. Rama: main (el usuario decide commit y push). Pruebas: vitest (`apps/api`, `apps/web`).

## Specs

- S1 — Pedido del usuario, textual: «dijeron que cuando un coordinador haga un comentario sea tipo google docs o word, que señalan una parte del documento y ahí hacen el comentario, para enfocarlo más». Decisión: «ok, hagamoslo, digamos que sí, la nota general no es que sea obligatori, sino al menos un comentario cualquiera / y biblioteca no, porque el solo puede decir acerca de la biblioteca como tal».
- S2 — En la revisión del sílabo enviado, Coordinación selecciona un texto o pulsa un campo y elige «Comentar». El comentario guarda el campo, la parte dentro del campo (entrada de lista, fila o columna, por ejemplo «Objetivo 2» o «Unidad 3 › Semana 2»), la cita señalada y el texto del comentario. Puede dejar varios.
- S3 — Partes que el docente no edita: en el texto fijo de la plantilla no hay «Comentar» y se lee «Esto lo pone la plantilla de Administración»; en los datos de la malla (código, horas, créditos, prerrequisitos) se lee «Esto viene de la malla: corríjalo en Malla». El servidor rechaza un comentario sobre un campo que ese docente no puede editar.
- S4 — «Solicitar corrección» exige al menos un comentario: uno anclado o la nota general (la nota general deja de ser obligatoria por sí sola).
- S5 — El docente ve cada comentario junto a su campo con la cita resaltada; las pestañas de las secciones con comentarios llevan un número; corrige y reenvía. Sin «Listo» (L5).
- S6 — En la siguiente revisión, Coordinación ve cada comentario anterior con el texto de antes y el de ahora de ese campo.
- S7 — Se guarda en `revisiones_silabo` (columna jsonb con la lista de comentarios), sin tabla nueva; se escribe una sola vez junto con la corrección (trigger `proteger_revision_silabo`).
- S8 — Biblioteca no cambia: sigue con sus motivos por libro.
- S9 — Docs, guías y ayuda de pantalla de Coordinación y Docente al día, cortas.

## Decisiones de diseño

- D1 — `correccion_justificacion` sigue NOT NULL (`revisiones_silabo_correccion_completa_check`): si no hay nota general, el servidor la arma con los comentarios, una línea «Parte: comentario» por cada uno, como Biblioteca. El historial y `reviewCommentsOf` siguen leyéndola.
- D2 — Columna nueva `correccion_comentarios jsonb` (arreglo) en `revisiones_silabo`, escrita una sola vez en el mismo UPDATE de `requestCorrection`; la migración recrea `proteger_revision_silabo` con esa columna en la lista (patrón de `20261202130000_correccion_destino_editable`).
- D3 — Ancla: `section_key` + `field_key` + `part` (texto como «Objetivo 2» o «Unidad 3 › Semana 2», opcional) + `quote` (cita, opcional) + `text`. El servidor valida cada ancla contra `contenido_enviado` y contra que el campo sea del docente (`teacherEditable`/`isTeacherField`).
- D4 — Origen de cada parte en la vista de revisión: se marca al dibujar el documento (`renderFreeText` con `options.node`): nodos de variable → «malla», campo institucional → «plantilla», el resto del campo del docente → comentable.
- D5 — Se ve «Cambiado» solo cuando el texto actual del campo difiere del enviado. (Hubo un «Listo» en el navegador; se quitó en L5.)
- D6 — S6: el detalle de la revisión trae los comentarios de la revisión anterior con el antes y después de su campo (reutiliza `flatten` de `revisionDiff.ts`).

## Tasks

- [x] T0 (explorador) — mapa del flujo de revisión y corrección (L2).
- [x] T1 (S2–S9; ruta: escritor delegado) — implementación, pruebas y documentación; sin commit (lo decide el usuario). Evidencia en L3.
- [x] T2 (verificador independiente; motivo: ítems de riesgo 1 y 3) — S2–S8 PASS, sin bloqueos (L6).
- [x] T3 (padre) — migración en producción (L6).

## Log

- L1 (2026-12-02) — Pedido: «Otra corsa aparte, dijeron que cuando un coordinador haga un comentario sea tipo google docs o word, que señalan una parte del documento y ahí hacen el comentario, para enfocarlo más, en nuestro caso cómo lo haríamos? imagina que el coordinador señala algo que no sabe si el docente pueda editarlo o no?» Respuesta del usuario: «ok, hagamoslo, digamos que sí, la nota general no es que sea obligatori, sino al menos un comentario cualquiera / y biblioteca no, porque el solo puede decir acerca de la biblioteca como tal».
- L2 (2026-12-02) — Mapa: revisión de Coordinación en `coordinacion/revisiones/[revision]/CoordinationReviewDetailPage.tsx` (vista `SyllabusDocumentPreview`, solo `data-section`/`data-field`; diálogo «Solicitar corrección» 390-436); `requestCorrectionFor` en `server/syllabus/reviewDecisions.ts:98-133`, UPDATE en `reviewDecisionStore.ts:82-86`; esquema `changeRequestSchema` en `packages/shared/src/schemas/syllabus.ts:27-33` (justificación obligatoria 10–10000); trigger en `20261202130000_correccion_destino_editable`; docente: `TeacherSyllabusDetailPage.tsx` (`reviewComments`, `goToPart`), `SyllabusTeacherForm.tsx` (contador en pestañas, `data-field-key`); `presentSnapshot` pierde el origen al resolver (`resolveDocument`). Biblioteca guarda sus libros como texto en `correccion_justificacion`.
- L3 (2026-12-02) — T1 hecho. RED observado antes de implementar (shared: esquema; API: `reviewDecisions`, `syllabusDetail`, `reviewDetails`; web: 4 pruebas de la revisión contra la página base y 2 del docente). Migración `20261202190000_comentarios_de_coordinacion` aplicada en la base local; en psql (con rollback) una segunda escritura de `correccion_comentarios` da «El registro histórico es inmutable». Verde: shared 210, API 3079 (+ tsc), web 1705 + 4 omitidas (+ tsc, eslint). Agregado no pedido textualmente: el aviso «Esto lo pone Coordinación en el proyecto de carrera» para un campo de carrera que el docente no edita.
- L4 (2026-12-02) — Padre: en el navegador la parte salía «Punto 1» para el objetivo 2 (cada entrada de una lista de bloque es su propia `<ul>`); `partOf` ahora numera entre los puntos del campo (`entryNumber`, `apps/web/src/lib/reviewComments.test.ts`). Prueba local completa: Coordinación comentó «Objetivos específicos › Punto 2», «Solicitar corrección (1)», envió; el docente ve el aviso, el contador en la pestaña 3 y el comentario junto al campo. Quitado `aria-required` de la nota general (es opcional). Ensayo de ambas migraciones sobre copia de producción: OK.
- L5 (2026-12-02) — Usuario: «si solo es para eso, entonces quita el botón de listo». Quitados el botón, su `localStorage` (`doneStorageKey`/`readDone`/`writeDone`) y el campo `done`; la pestaña cuenta todos los comentarios de la sección. Guías, ayuda y `docs/sistema.md` al día.
- L6 (2026-12-02) — Verificador: S2–S8 PASS sobre copias de la base local (422 dejan los datos iguales; nota sola igual que antes; trigger inmutable; migración idempotente; otro docente recibe 403). Decisión del padre: la justificación armada con los comentarios pasaba de 10 000 (50 × 2000 → 100 699); `correctionCommentsText` ahora corta en `JUSTIFICATION_MAX` con «…» (los comentarios completos siguen en `correccion_comentarios`). Quitados los comentarios de código agregados (regla de AGENTS.md). Avisos sin cambio: el mensaje de nota corta dice «nota general»; la regla de qué edita el docente se lee de la plantilla vigente. Producción: `correccion_comentarios jsonb` y trigger `proteger_revision_silabo` presentes.
