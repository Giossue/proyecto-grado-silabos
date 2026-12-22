# El asistente lee completos los documentos de apoyo

Objetivo: que el asistente del docente conteste sobre los documentos de apoyo leyéndolos enteros, con DeepSeek o con Gemini, y que Administración elija cuál en pantalla. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Pedido del usuario (2026-12-22), textual: «o sea, añade la opción con gemini, tengamos las 2 opciones». Antes: «No, quitemos lo de vectores y demás».
- S2 — Elegido por el usuario (2026-12-22): el selector va en pantalla, en Administración › Configuración › «Asistente del docente». Cambia en parte la decisión anterior («el proveedor de IA no se configura en pantalla»): solo se elige quién lee los documentos; las claves y los modelos siguen en el servidor.
- S3 — El asistente sigue siendo el mismo (`AI_*`). Gana la herramienta `leer_documentos` (números de documento y pregunta), que manda el texto completo al lector elegido y recibe la respuesta con sus páginas.
- S4 — Se manda el texto que ya está en `fragmentos_documento_apoyo`, con sus páginas; no se sube ningún archivo ni se guarda nada en el proveedor (Gemini con `store: false`). Sin migración.
- S5 — Una opción sin clave en el servidor sale apagada. Si el lector elegido no tiene clave o falla, no se usa el otro por su cuenta: el asistente sigue con la búsqueda, el índice y las páginas.
- S6 — Tope de 400.000 caracteres por lectura (supuesto: unas 120 páginas); si se pasa, el asistente pide menos documentos o usa índice y páginas.

## Tasks

- [x] T1 (S3–S6) — lector (`documentReader.ts`), herramienta, instrucciones y pruebas de la API.
- [x] T2 (S2, S5) — ajuste `teacher_assistant.document_reader`, pantalla, guía y pruebas.
- [~] T3 — prueba real con los dos lectores, `temp/sistema.md`, revisión y producción (`GEMINI_API_KEY` en Dokploy).

## Log

- L1 (2026-12-22) — medición previa con guía, proyecto de carrera y reglamento juntos, como texto con páginas (216.000 caracteres): `deepseek-flash` 24 de 24, 4 s y unos 0,0004 USD por pregunta con caché (0,01 sin ella); `gemini-helium` 6 de 6, 7 s y unos 0,08 USD. Los dos citan la página y avisan de la contradicción de 17 y 20 convenios. Mediciones anteriores en `busqueda-semantica-documentos.md`, L6.
- L2 (2026-12-22) — T1 y T2 hechas. Prueba real con el asistente completo (`runTeacherAssistant`, `deepseek-v4-pro`) y los tres PDF: con los dos lectores elige `leer_documentos` por su cuenta, cita la página y avisa de la contradicción de convenios; de 11 a 20 s por respuesta. Falta la revisión y producción (`GEMINI_API_KEY` en Dokploy; sin migración).
- L3 (2026-12-22) — revisión independiente (`/code-review low`): el lector podía agotar el tiempo de la respuesta; ahora los dos intentos comparten un tope y se reservan 30 s. Subido en `e11c37ec` y publicado en producción con DeepSeek. Falta `GEMINI_API_KEY` en Dokploy (la pone el usuario) y probarlo allá con un documento real.
