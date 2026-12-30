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

- [x] T1 (S2–S4, S8) — índice y resumen al subir: `1bacfb08`.
- [x] T2 (S5, S6, S9) — herramientas e instrucciones: `1bacfb08`.
- [x] T3 (S7) — «Volver a procesar», API y pantalla: `f6e20440`.
- [x] T4 (S1–S9) — medido en una copia con IA real, documentación y commits: `6bf1e904` y el del prompt del índice.

## Log

- L1 (2026-12-30) — Pedido en S1. Cambia la decisión del 2026-12-22 de no guardar texto de los PDF (`lectura-completa-documentos.md`, L5): entonces era texto suelto de `pdftotext` y OCR; ahora lo escribe la IA, por secciones.
- L2 (2026-12-30) — Correcciones, textuales: «no es que se guarde totalmente el documento, pero si un resumen muy enfocado», «no hay como llamarlo extracto, eso suena raro», «mejor llamalo resumen».
- L3 (2026-12-30) — Mediciones facilitadas: 25 de 25 preguntas difíciles, 12 de 12 de documentos y 17 de 17 de redondeo correctas; mediana de 8 s en generales y 10 s en el resto, costo por pregunta casi igual y 0 respuestas dañadas.
- L4 (2026-12-30) — La suite web pasó con 2319 pruebas en dos trozos y `--maxWorkers=2`; los 84 fallos anteriores se debieron a la carga del equipo. `pnpm test:cambios` falla en `packages/ui-core` porque no tiene Vitest instalado; no está relacionado con esta tarea.
- L5 (2026-12-30) — El prompt nuevo pide ejemplos numéricos de redondeo y señalar contradicciones; las instrucciones amplían lo que aplica el docente, como recalificación y actas. Los cuatro archivos pasan sus pruebas, pero no se han comprobado con IA real: uno de los tres PDF no terminó de procesarse en una prueba. Quedan sin commit hasta que el usuario decida comprobarlos.
- L6 (2026-12-30) — Comprobado el prompt del índice con IA real, en una copia: los tres PDF se procesaron en unos 2 minutos por 0,05 USD, sin atascos. El índice señala la contradicción de los convenios (17 en la sección 2.5 y «veinte» en la 5) y deja marcadas las páginas que el modelo no nombró (Reglamento: 2-3, 14-15 y 17). 9 preguntas en el navegador, todas bien: 8,7 da A con la página 11, convenios 17 y 20, rectificación del acta (Vicerrectorado, ocho días, página 16), 6,77 en la recuperación, «Enviar» rechazado por ACD 40 de 48, prerrequisito, Google Meet y Zoom, examen complexivo y un saludo. Costo de la prueba: unos 0,07 USD.
