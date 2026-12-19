# Comentarios de Coordinación marcados sobre el PDF

El coordinador selecciona texto en el PDF del sílabo en revisión, lo comenta y queda resaltado en amarillo; el comentario llega al docente junto al campo, con la cita. Rama: main. Pruebas: vitest (`apps/web`, `packages/shared`). Entrega: commits en main, sin subir. A prueba: si no le gusta al usuario, se deshace.

## Specs

- S1 — Pedido (2026-12-19): «se puede aprovechar las anotaciones que tienen los pdfs para las revisiones?», «como se va a marcar con amarillo donde están las marcas? … con PDF.js?» y «ok, hagamos, sino me gusta lo deshacemos». Retoma lo que en `revision-con-pdf.md` (L4) se dejó fuera.
- S2 — Mientras Coordinación puede decidir sobre la versión actual, el PDF se dibuja con PDF.js (lienzo y capa de texto), con el mismo alto y fondo que el visor de siempre. En los demás casos (aprobado, versión anterior, sin permiso) sigue el visor del navegador con su barra.
- S3 — (L3) Sin seleccionar texto: cada campo que el docente puede editar (`commentable`) lleva un ícono de comentar en el margen derecho del PDF, a la altura donde empieza su texto (la app busca en el texto del PDF el comienzo de la respuesta y, si es muy corta, el nombre del campo). Al pulsarlo se escribe el comentario de ese campo, sin cita.
- S4 — Un comentario por campo; el ícono queda amarillo cuando el campo tiene comentario, y al pulsarlo se puede cambiar o quitar. Los comentarios viven en la página hasta enviar la corrección (sin tabla nueva: van en `comments` de la solicitud de corrección, que la API ya valida).
- S5 — «Solicitar corrección» lista los comentarios y deja la nota general opcional cuando hay comentarios (la regla ya existe en `changeRequestSchema`).
- S6 — El docente ve cada comentario junto a su campo (ya existe en `SyllabusTeacherForm`). Supuesto: el resaltado sobre la vista previa del docente queda para después si el usuario lo pide.
- S7 — Ayuda y guía de la pantalla al día.

## Tasks

- [x] T1 (S2–S4) — Visor con PDF.js (`ReviewPdfViewer`, `pdfjs-dist` 6.5, «worker» con `new URL(…, import.meta.url)`), búsqueda del campo (`lib/reviewQuotes.ts`) y resaltados. Ruta: en línea. Si PDF.js falla, vuelve el visor del navegador.
- [x] T2 (S5–S7) — Ventana de corrección con la lista, ayuda y guía, pruebas y prueba en el navegador. Ruta: en línea.

## Log

- L1 (2026-12-19) — «ok, hagamos, sino me gusta lo deshacemos», tras explicar que el visor del navegador no deja leer las marcas y que con PDF.js la app sabe qué se seleccionó.
- L2 (2026-12-19) — Evidencia: `reviewQuotes.test.ts` (6), `CoordinationReviewDetailPage.test.tsx` (28, con el visor simulado), guía y ayuda (169 en web, 100 en operaciones de la API). Navegador (pestaña aparte del Coordinador, Estructuras Discretas B enviado por la API con las respuestas de Algoritmos A): 9 páginas con capa de texto, «Comentar» sobre la selección, ventana con «Descripción de la asignatura» y la cita, resaltado amarillo y la lista en «Solicitar corrección». No se envió la corrección: el sílabo queda en revisión para que el usuario lo pruebe. El CSS de la capa de texto va en `ReviewPdfViewer.css`. Pendiente: probar `next build` (el «worker» solo se probó en desarrollo).
- L3 (2026-12-19) — «no podemos hacer mejor que salga como un ícono que sea como el de comentar en cada pregunta y ya? para evitar eso de señalar?»; de las dos propuestas eligió «el primero» (ícono en el margen del PDF). Se quita la selección. Navegador (Estructuras Discretas B): 22 de 23 campos ubicados; falta uno cuya respuesta es «Sí» y cuyo nombre no sale en el PDF. Las dos bibliografías quedan a la misma altura y sus íconos van lado a lado. Pruebas: `reviewQuotes.test.ts` (6) y la pantalla (28).
- L4 (2026-12-19) — «POrque sale así en algunas? … si en el formulario no son separados?? analiza bien como tal el formulario como se comporta»: en el formulario cada campo es un bloque aparte con su título, en orden. La búsqueda ahora usa el título del campo y textos de 10 letras o más, y busca el campo siguiente después de todo el anterior («Complementaria» caía en la tabla «Básica» por «e-libro»). «Mira, este se ve así, pero es de acá … no estás haciendo bien»: cada ícono queda a la altura real de su campo; solo los de la misma línea van lado a lado.
