# Revisión de Coordinación con el PDF real

El coordinador revisa el sílabo como saldrá (el Word de Administración convertido a PDF), con los comentarios y los cambios en un panel al lado. Rama: main. Pruebas: vitest (`apps/api`, `apps/web`). Entrega: commits por unidad en main, sin subir.

## Specs

- S1 — Pedido (2026-12-13): «SAbes que noto que no se parece el silabo que ve el coordinador con la plantilla, por qué psa eso?». Opción elegida: «1» = «El PDF real como vista principal y los comentarios en un panel al lado: el coordinador ve el sílabo tal cual saldrá. Comenta eligiendo la sección y la pregunta en el panel, no marcando el texto. Los cambios respecto al envío anterior se listarían en ese panel».
- S2 — PDF de una revisión para Coordinación: una ruta nueva sirve el PDF de una revisión concreta (también la que sigue en revisión), con el mismo armado que la vista previa del docente (firmas y fechas que ya tenga, Word actual si está en revisión, el de su envío si no, y el actual si ese ya no existe). Solo para el coordinador de esa carrera (mismos permisos que ver la revisión).
- S3 — Vista principal: la página de la revisión muestra ese PDF dentro de la página (`DocumentPdf`). Si el PDF no se puede preparar, se muestra el aviso de siempre de `DocumentPdf` y la vista armada actual como respaldo, para que la revisión no se trabe.
- S4 — Sin panel (L5, «Mejor borra esto nomás»): la página no tiene panel de comentarios por pregunta ni lista de cambios ni comentarios anteriores. «Solicitar corrección» pide la nota general (la API ya acepta una nota sin comentarios).
- S5 — (retirado en L5; antes: lista de cambios en el panel).
- S6 — Lo demás de la página se mantiene: estado, historial, aprobar, firmar y aprobar, reiniciar y los diálogos. Se quitan la selección de texto («Comentar» sobre el documento) y los botones «Comparar» y «Resaltar».
- S7 — El docente no cambia: sus comentarios se ven como hoy (sin cita).
- S9 — Historial de versiones (L7): al elegir una versión se ve el PDF de esa revisión (la ruta de S2) en lugar de la vista armada; se quita «Resaltar los cambios». La lista de versiones y sus eventos siguen igual.
- S8 — Ayudas (tutorial de pantalla), documentación y la prueba de extremo a extremo al día.

## Tasks

- [x] T1 (S2) — Ruta `GET /coordination/reviews/{revision}/pdf` con pruebas. Ruta: delegada (unidad A, paralela). Hecha: GET y HEAD (213 filas en el contrato), solo el coordinador de la carrera (403 a Biblioteca, docentes y otras carreras), PDF guardado si está aprobada, «current»/«pinned» según el estado; 5 pruebas nuevas en `reviewDetails.test.ts`.
- [x] T2 (S3–S7) — Página de revisión con PDF, sin panel (L5) y cabecera recortada (L6), pruebas y tutorial. Ruta: delegada (unidad B, paralela; usa el contrato de T1).
- [x] T4 (S9) — Historial con el PDF de cada versión. Ruta: en línea, después de T2 (comparte `api/reviews.ts`). Pruebas escritas después del cambio (no hubo RED previo).
- [x] T3 (S8) — Documentación, verificación de conjunto y revisión en el navegador. Ruta: en línea.

## Log

- L1 (2026-12-13) — «SAbes que noto que no se parece el silabo que ve el coordinador con la plantilla, por qué psa eso?» Se explicó que la revisión usa una vista armada (`SyllabusDocumentPreview`) para comentar por texto y resaltar cambios; el usuario eligió «1».
- L2 (2026-12-13) — Mapa (explorador de solo lectura): solo `CoordinationReviewDetailPage.tsx` usa `CommentableDocument`; un comentario con solo `section_key`, `field_key` y `text` ya es válido en `changeRequestSchema`, `anchoredComments` y la pantalla del docente; no hay ruta para el PDF de una revisión en curso (`openRevisionPdf` solo sirve aprobadas); `DocumentPdf` se puede reusar; `comparison.changes` trae sección, pregunta, tipo de cambio y valores. Biblioteca y el historial siguen con la vista armada (fuera de este pedido).
- L3 (2026-12-13) — Se espera a que termine la prueba de extremo a extremo en curso, que usa esta pantalla, antes de escribir código. Riesgo previsto: ítem 2 (ruta nueva con permisos por carrera).
- L4 (2026-12-13) — Se ofreció comentar sobre el PDF real (marcas ocultas por campo) o un editor propio. El usuario: «mejor no, que se vayan nomás, sigue con lo que estabas haciendo». Se mantiene S1–S8 tal cual: comentarios desde el panel, sin marcar texto.
- L5 (2026-12-13) — Al ver el panel en vivo: «Mejor borra esto nomás». Se retira el panel entero (comentarios por pregunta, cambios y comentarios anteriores); se reescriben S4 y S5 y se avisa al escritor de T2.
- L6 (2026-12-13) — «Borra en dónde está acá y el periodo»: la cabecera de la revisión queda con el título, la etiqueta de estado y el nombre del docente; se avisó al escritor de T2.
- L7 (2026-12-13) — Sobre el historial («Pero aún sale así», y «ok» a la propuesta): cada versión se ve con su PDF y se quita «Resaltar los cambios» (S9, T4).
- L8 (2026-12-13) — «Quisiera que acá se ponga en pantalla como sale en vista previa así mismo el loading y eso, igual el ancho que ocupa y todo eso»: la revisión y el historial usan el ancho de la vista previa del docente (`max-w-screen-2xl`, sin ancho de hoja) y el mismo círculo de carga (`PreviewLoading`, compartido con la vista previa del docente).
- L9 (2026-12-13) — Verificador independiente: S2, S3, S4, S6, S7 y S9 cumplidos; permisos probados contra `coordinationReviewPdfFor` (solo el coordinador de la carrera con su rol activo; 403 a otra carrera, docente, Biblioteca, admin, sin rol, inactivo). Un bloqueo: la prueba e2e del historial seguía buscando «Resaltar cambios»; corregida. Avisos: una revisión aprobada con PDF aún en preparación se convierte de nuevo (el docente recibe 409); la ruta de comparación de la API queda sin uso en la web; el mensaje 422 cambió a «Escriba la nota para el docente.». Navegador: revisión e historial muestran el PDF real.
- L10 (2026-12-13) — «ok, solo que no salga el sidebar»: la revisión oculta el menú lateral con un estado genérico (`useHiddenSidebar`), también mientras carga; prueba nueva en `CoordinationReviewDetailPage.test.tsx`.
- L11 (2026-12-13) — «Aquí debe salir el header de siempre, no este que está acá»: el historial pasa del grupo `(editor)` (barra propia, ahora borrado junto con `SyllabusEditorLayout`) a `(shell)`, con `PageFrame`, «Volver a la revisión», sin menú lateral y las versiones en un recuadro al lado del PDF.
- L12 (2026-12-13) — «creo que lo de historial debería mejor sacar la lista de los estos, sin mandar a una página, y que salga como el agente de docente, esa sheet que aparece y desaparece»: el historial pasa a un panel acoplado en la revisión (`DockedPanel`, generalizado desde `AssistantWindow`), con `ReviewVersions`; elegir una versión anterior muestra su PDF solo para consulta. Se borra la página del historial (404), su ruta en `routes.ts`/`routeTable.ts`, su guía y su ayuda; la ayuda de la revisión se reescribe sin «Comentar» ni «Comparar».
- L13 (2026-12-13) — «Borremos esto de acá si es una versión que no es la actual»: en una versión anterior no se muestran la etiqueta de estado ni «Versión N (anterior) · solo consulta» (ni otros avisos de la cabecera).
