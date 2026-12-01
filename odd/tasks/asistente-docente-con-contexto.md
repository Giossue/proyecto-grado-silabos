# Asistente del docente con malla y documentos de apoyo

Objetivo: que el asistente del formulario del docente responda con la malla de la carrera, los documentos de apoyo de Coordinación (texto extraído, con OCR de respaldo) y lo que el docente escribe.
Rama: `Giossue/monkfish` (desde `main` 2e50fae). Entrega: `ask-on-risk`. Pruebas: `vitest` (`apps/api`, `apps/web`, `packages/shared`).

## Specs

- **S1** (pedido, textual): «el agente debe poder alimentarse a partir de los documentos de apoyo que suba el coordinador, pensaba que una bd vectorizada tal vez, y usando alun modelo OCR para analizar los documentos». Decisión del usuario (L3): sin base vectorial; búsqueda de texto de PostgreSQL en español sobre trozos con su página; OCR local (Tesseract `spa`) solo para páginas sin texto. Los documentos «pdfs suelen ser».
- **S2** (pedido, textual): «que el agente pueda leer los campos que tiene disponible el docente». Ya existe (`leer_campos`, con el permiso de lectura de Administración); se conserva.
- **S3** (pedido, textual): «que el agente tenga como contexto toda la malla, igual por si acaso para que pueda responder». Herramienta para leer la malla de la asignatura: materias por ciclo, códigos, créditos, horas y prerrequisitos. Caso de producción que debe responder: «¿Cuál es el requisito de la asignatura Inteligencia Artificial?».
- **S4** (pedido, textual): «que el agente pueda leer lo que escribe el docente y ahi para que pueda incluso tener más contexto». Ya existe: `leer_campos` devuelve el borrador y lo pendiente se guarda antes de enviar; se conserva.
- **S5** (supuesto, por seguridad): el texto de los documentos es dato, no instrucción; Administración puede apagar el uso de los documentos por el asistente; se actualizan la guía de la pantalla y `docs/sistema.md`.

## Tasks

- [ ] T1 (S3, S4) — Datos de la asignatura completos (código, ciclo, carrera, malla, prerrequisitos con nombre) y herramienta `leer_malla`; prompt sin «pide prerrequisitos». Ruta: en línea.
- [ ] T2 (S1) — Extracción: tabla de trozos por documento y página (`tsvector` en español), job en la cola `documentos` con `pdftotext` y OCR de respaldo, al subir o reemplazar; Dockerfile con poppler y Tesseract. Riesgo: ítems 1 (migración) y 5 (imagen). Ruta: en línea.
- [ ] T3 (S1, S5) — Herramienta `buscar_en_documentos` (documentos de la carrera, con título y página), interruptor de Administración y reglas del prompt. Ruta: en línea.
- [ ] T4 (S5) — Guía de la pantalla, `docs/sistema.md` y verificación independiente (ítems 1 y 5).

## Log

- L1 (2026-12-01) — Pedido original, textual: «Ahora me pidieron algo, básicamente toca mejorar el agente que está dentro del formulario del docente, me dijeron que: el agente debe poder alimentarse a partir de los documentos de apoyo que suba el coordinador, pensaba que una bd vectorizada tal vez, y usando alun modelo OCR para analizar los documentos. y que el agente pueda leer los campos que tiene disponible el docente, y que el agente tenga como contexto toda la malla, igual por si acaso para que pueda responder, y eso sería todo. Ah y de igual manera que el agente pueda leer lo que escribe el docente y ahi para que pueda incluso tener más contexto, son esas cosas, entonces con eso podríamos trabajarr, qué opinas tú?»
- L2 (2026-12-01) — Respuestas del usuario: «1. pdfs suelen ser 2. Era una idea mia, pero si crees que no es necesario entonces lo omitimos» y «ok, si, porque el agente cuando lo probé ayer era super malo, puedes revisar las conversaciones en la bd de produccion con pgpass».
- L3 (2026-12-01) — Producción (solo lectura): 2 sesiones del docente, 4 pedidos, modelo `deepseek:deepseek-flash`. Preguntó por el requisito de «Inteligencia Artificial» y de «Programación Web I»; el asistente leyó solo campos, respondió «NINGUNO» desde Correquisitos y pidió el dato. Causa: `subjectData()` (`ai/teacherContext.ts`) descarta `subject.prerequisites` que ya guarda `datos_academicos_silabo`; no hay herramienta de malla; el prompt (`ai/teacherPrompt.ts`) manda pedir prerrequisitos al docente. Producción: 0 documentos de apoyo, 26 requisitos, 16 campos con lectura IA.
- L4 (2026-12-01) — Mapa: cada asignatura tiene una malla (`asignaturas.malla_id`); no hay tabla de correquisitos (es campo del docente). `TeacherTool.run` es síncrono. Los PDF no lanzan el job de vista; los demás pasan a `vista.pdf` con Gotenberg. API y worker comparten `apps/api/Dockerfile` (`node:24-bookworm-slim`). Siguiente: T1.
