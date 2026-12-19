# Comentarios de Coordinación marcados sobre el PDF

El coordinador selecciona texto en el PDF del sílabo en revisión, lo comenta y queda resaltado en amarillo; el comentario llega al docente junto al campo, con la cita. Rama: main. Pruebas: vitest (`apps/web`, `packages/shared`). Entrega: commits en main, sin subir. A prueba: si no le gusta al usuario, se deshace.

## Specs

- S1 — Pedido (2026-12-19): «se puede aprovechar las anotaciones que tienen los pdfs para las revisiones?», «como se va a marcar con amarillo donde están las marcas? … con PDF.js?» y «ok, hagamos, sino me gusta lo deshacemos». Retoma lo que en `revision-con-pdf.md` (L4) se dejó fuera.
- S2 — Mientras Coordinación puede decidir sobre la versión actual, el PDF se dibuja con PDF.js (lienzo y capa de texto), con el mismo alto y fondo que el visor de siempre. En los demás casos (aprobado, versión anterior, sin permiso) sigue el visor del navegador con su barra.
- S3 — Al seleccionar texto aparece «Comentar». La app busca la cita en los campos que el docente puede editar (`commentable`); si está, abre la ventana para escribir el comentario con la cita y el nombre del campo. Si no está (texto de la plantilla, de la malla o entre dos campos), avisa en una frase que lo escriba en la nota general.
- S4 — Cada comentario guardado se resalta en amarillo sobre su texto; al pulsar el resaltado se puede cambiar o quitar. Los comentarios viven en la página hasta enviar la corrección (sin tabla nueva: van en `comments` de la solicitud de corrección, que la API ya valida).
- S5 — «Solicitar corrección» lista los comentarios y deja la nota general opcional cuando hay comentarios (la regla ya existe en `changeRequestSchema`).
- S6 — El docente ve cada comentario junto a su campo con la cita en amarillo (ya existe en `SyllabusTeacherForm`). Supuesto: el resaltado sobre la vista previa del docente queda para después si el usuario lo pide.
- S7 — Ayuda y guía de la pantalla al día.

## Tasks

- [x] T1 (S2–S4) — Visor con PDF.js (`ReviewPdfViewer`, `pdfjs-dist` 6.5, «worker» con `new URL(…, import.meta.url)`), búsqueda del campo (`lib/reviewQuotes.ts`) y resaltados. Ruta: en línea. Si PDF.js falla, vuelve el visor del navegador.
- [x] T2 (S5–S7) — Ventana de corrección con la lista, ayuda y guía, pruebas y prueba en el navegador. Ruta: en línea.

## Log

- L1 (2026-12-19) — «ok, hagamos, sino me gusta lo deshacemos», tras explicar que el visor del navegador no deja leer las marcas y que con PDF.js la app sabe qué se seleccionó.
- L2 (2026-12-19) — Evidencia: `reviewQuotes.test.ts` (6), `CoordinationReviewDetailPage.test.tsx` (28, con el visor simulado), guía y ayuda (169 en web, 100 en operaciones de la API). Navegador (pestaña aparte del Coordinador, Estructuras Discretas B enviado por la API con las respuestas de Algoritmos A): 9 páginas con capa de texto, «Comentar» sobre la selección, ventana con «Descripción de la asignatura» y la cita, resaltado amarillo y la lista en «Solicitar corrección». No se envió la corrección: el sílabo queda en revisión para que el usuario lo pruebe. El CSS de la capa de texto va en `ReviewPdfViewer.css`. Pendiente: probar `next build` (el «worker» solo se probó en desarrollo).
