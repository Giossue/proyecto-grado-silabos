# Documentos de apoyo: índice y resumen guardados

Al subir un PDF, la IA guarda un índice completo y un resumen enfocado de cada sección. El asistente del docente lee de la base y abre el PDF solo si lo que busca no está. Rama: main. Pruebas: vitest y las mismas preguntas de `asistente-docente-flash.md` en una copia aparte.

## Specs

- S1 — Pedido (2026-12-30), textual: «creo que está muy mal enfocado las herramientas», «ver_tablas... muy mal esto», «leer_documentos... no abre los documentos, para algo existe ya en la bd no?», «responder: ok pero ponle responder_docente». Y del lector: «1. Subo pdf 2. LLM lee paginas y las pasa a markdown + JSON 3. Genera un indice para saber donde leer 4. Genera el detallado 5. Si falla no genera eso y solo sube el pdf, con la posibilidad de que intente generar de nuevo 6. Si no se pudo generar el resumen o el indice entonces el agente podrá leerlo por la API 7. Si se borra se borra el archivo y lo que se guardó».
- S2 — Corrección (L2): no se guarda el documento entero, «si un resumen muy enfocado». Se llama «resumen».
- S3 — El índice nombra todas las secciones con sus páginas, también las que no sirven para un sílabo, y ninguna página queda sin nombrar.
- S4 — El resumen va por sección: Markdown con cifras, condiciones, responsables y página; las tablas, en JSON. Lo que no sirve para un sílabo queda sin resumen y el índice dice que está solo en el PDF.
- S5 — Herramientas: `leer_campos`, `leer_malla`, `ver_indice_documentos`, `leer_documento` (documento y páginas; lee lo guardado, y el PDF si no hay o si se pide), `buscar_en_sitios_confiables`, `leer_sitio_web` y `responder_docente`. Se quitan `ver_fichas`, `ver_tablas` y `leer_documentos`.
- S6 — Sin índice, el asistente lee el PDF como hasta ahora.
- S7 — Un documento que no se pudo procesar tiene «Volver a procesar», para quien lo sube.
- S8 — Sin migración: va en `documentos_apoyo.indice_documento` y se borra con el documento. Lo guardado con el formato anterior se vuelve a armar con `documents:index`.
- S9 — Las instrucciones que Administración ya guardó con los nombres anteriores siguen valiendo, y las respuestas antiguas conservan sus pasos.

## Tasks

- [ ] T1 (S2–S4, S8) — índice y resumen al subir, en línea.
- [ ] T2 (S5, S6, S9) — herramientas e instrucciones, en línea.
- [ ] T3 (S7) — «Volver a procesar», API y pantalla, en línea.
- [ ] T4 — medir en una copia con las mismas preguntas, documentación y commits.

## Log

- L1 (2026-12-30) — Pedido en S1. Cambia la decisión del 2026-12-22 de no guardar texto de los PDF (`lectura-completa-documentos.md`, L5): entonces era texto suelto de `pdftotext` y OCR; ahora lo escribe la IA, por secciones.
- L2 (2026-12-30) — Correcciones, textuales: «no es que se guarde totalmente el documento, pero si un resumen muy enfocado», «no hay como llamarlo extracto, eso suena raro», «mejor llamalo resumen».
