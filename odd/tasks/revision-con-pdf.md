# Revisión de Coordinación con el PDF real

El coordinador revisa el sílabo como saldrá (el Word de Administración convertido a PDF), con los comentarios y los cambios en un panel al lado. Rama: main. Pruebas: vitest (`apps/api`, `apps/web`). Entrega: commits por unidad en main, sin subir.

## Specs

- S1 — Pedido (2026-12-13): «SAbes que noto que no se parece el silabo que ve el coordinador con la plantilla, por qué psa eso?». Opción elegida: «1» = «El PDF real como vista principal y los comentarios en un panel al lado: el coordinador ve el sílabo tal cual saldrá. Comenta eligiendo la sección y la pregunta en el panel, no marcando el texto. Los cambios respecto al envío anterior se listarían en ese panel».
- S2 — PDF de una revisión para Coordinación: una ruta nueva sirve el PDF de una revisión concreta (también la que sigue en revisión), con el mismo armado que la vista previa del docente (firmas y fechas que ya tenga, Word actual si está en revisión, el de su envío si no, y el actual si ese ya no existe). Solo para el coordinador de esa carrera (mismos permisos que ver la revisión).
- S3 — Vista principal: la página de la revisión muestra ese PDF dentro de la página (`DocumentPdf`). Si el PDF no se puede preparar, se muestra el aviso de siempre de `DocumentPdf` y la vista armada actual como respaldo, para que la revisión no se trabe.
- S4 — Panel de comentarios: al lado del PDF (debajo en pantallas chicas), el coordinador elige la sección, luego la pregunta (solo las que el docente puede corregir, `commentable`) y escribe la corrección; «Agregar» la suma a la lista. Cada comentario de la lista se puede quitar. «Solicitar corrección (N)» envía los mismos datos que hoy (`section_key`, `field_key`, `text`, sin `quote` ni `part`).
- S5 — Cambios: si la revisión tiene un envío anterior, el panel lista los cambios respecto a él (sección, pregunta y si se agregó, quitó o cambió), con los datos de la comparación que ya existe. Los comentarios de la revisión anterior (`previous_comments`) también se muestran en el panel.
- S6 — Lo demás de la página se mantiene: estado, historial, aprobar, firmar y aprobar, reiniciar y los diálogos. Se quita la selección de texto («Comentar» sobre el documento) y los botones «Comparar» y «Resaltar», que pasan a ser la lista de cambios del panel.
- S7 — El docente no cambia: sus comentarios se ven como hoy (sin cita).
- S8 — Ayudas (tutorial de pantalla), documentación y la prueba de extremo a extremo al día.

## Tasks

- [ ] T1 (S2) — Ruta `GET /coordination/reviews/{revision}/pdf` con pruebas. Ruta: delegada (unidad A, paralela).
- [ ] T2 (S3–S7) — Página de revisión con PDF y panel, pruebas y tutorial. Ruta: delegada (unidad B, paralela; usa el contrato de T1).
- [ ] T3 (S8) — Documentación, verificación de conjunto y revisión en el navegador. Ruta: en línea.

## Log

- L1 (2026-12-13) — «SAbes que noto que no se parece el silabo que ve el coordinador con la plantilla, por qué psa eso?» Se explicó que la revisión usa una vista armada (`SyllabusDocumentPreview`) para comentar por texto y resaltar cambios; el usuario eligió «1».
- L2 (2026-12-13) — Mapa (explorador de solo lectura): solo `CoordinationReviewDetailPage.tsx` usa `CommentableDocument`; un comentario con solo `section_key`, `field_key` y `text` ya es válido en `changeRequestSchema`, `anchoredComments` y la pantalla del docente; no hay ruta para el PDF de una revisión en curso (`openRevisionPdf` solo sirve aprobadas); `DocumentPdf` se puede reusar; `comparison.changes` trae sección, pregunta, tipo de cambio y valores. Biblioteca y el historial siguen con la vista armada (fuera de este pedido).
- L3 (2026-12-13) — Se espera a que termine la prueba de extremo a extremo en curso, que usa esta pantalla, antes de escribir código. Riesgo previsto: ítem 2 (ruta nueva con permisos por carrera).
- L4 (2026-12-13) — Se ofreció comentar sobre el PDF real (marcas ocultas por campo) o un editor propio. El usuario: «mejor no, que se vayan nomás, sigue con lo que estabas haciendo». Se mantiene S1–S8 tal cual: comentarios desde el panel, sin marcar texto.
