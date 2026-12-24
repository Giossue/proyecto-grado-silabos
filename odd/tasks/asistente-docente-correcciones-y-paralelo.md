# Asistente del docente: correcciones, varios pedidos a la vez e instrucciones generales

Objetivo: que el asistente del docente sepa qué correcciones le pidieron, conteste a varios docentes a la vez y siga instrucciones que valgan para cualquier plantilla. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Instrucciones generales. Pedido del usuario (2026-12-24), textual: «Entonces toca cambiar eso, toca hacer el system prompt más general». Las reglas no nombran campos ni datos de una plantilla en particular (semanas, objetivos, evaluación…): se guían por los nombres, las ayudas y los límites que trae cada pedido. «Formato» y «Ejemplos» conservan casos concretos como muestra. La sugerencia «Compare mis textos con las horas y semanas» pasa a «Revise si mis textos concuerdan entre sí», porque las semanas ya no se envían.
- S2 — Varios docentes a la vez. Pregunta del usuario: «Cómo entonces cual es la mejor manera de hacer eso?». Propuesta aceptada: solo la cola `ia` pasa de 1 a 10 trabajos a la vez; las demás siguen de una en una. Va fijo en el código: del servidor solo se leen las claves y `AI_TIMEOUT` (`lectura-completa-documentos.md`, L8).
- S3 — Correcciones. Pregunta del usuario: «Ah, el agente puede ver los comentarios de los coordinadores y el bibliotecario??». Propuesta aceptada con «ok hazlo»: con el sílabo en «Corrección solicitada», el asistente recibe qué le pidieron y en qué campo, sin el nombre de quien lo escribió.
  - Solo la última corrección, la misma que el docente ve en pantalla.
  - Cada comentario va con su campo, al leerlo con `leer_campos`; el pedido marca qué campos tienen correcciones y trae el comentario general.
  - Un comentario sobre un campo que la IA no puede leer no se envía: solo se cuenta, para que el asistente le diga al docente que lo revise en pantalla (supuesto, por privacidad).
  - Un comentario que habla de discapacidad se omite entero (supuesto, por privacidad).
- S4 — Pruebas reales con Gemini mientras DeepSeek no tenga saldo. Usuario, textual: «No pasa nada, usa el de gemini en tal caso por ahora».

## Tasks

- [x] T1 (S1) — instrucciones, sugerencia y pruebas. Commit `592c9cea`.
- [x] T2 (S2) — 10 pedidos a la vez en la cola `ia` (`JOBS_AT_ONCE`). Commit `a333a3c6`.
- [x] T3 (S3) — correcciones en el pedido y en `leer_campos`, instrucciones, sugerencia y guía. Commit `8e615dfe`.
- [x] T4 (S1–S4) — prueba real de punta a punta en una copia de la base, `temp/sistema.md` y revisión independiente (`/code-review low`, sin hallazgos).
- [ ] T5 — repetir la comparación con DeepSeek cuando tenga saldo; hoy solo está comprobado con Gemini.

## Log

- L1 (2026-12-24) — Panorama del asistente a pedido del usuario: «Quisiera que sepas como funciona actualmente el agente del docente, solo ten en mente el panorama, para de ahí hacer modificaciones». Hallazgos: la cola `ia` atiende un pedido a la vez en todo el sistema; el asistente no recibe las correcciones; las instrucciones mencionan las semanas, que ya no se envían.
- L2 (2026-12-24) — Comparación antes y después con `deepseek-v4-pro` en alto, 12 preguntas y 6 a la vez. La cuenta de DeepSeek se quedó sin saldo (0,03 USD): 4 preguntas terminaron en las dos versiones, con respuestas equivalentes. Dos dieron «ocupado» justo antes de agotarse el saldo.
- L3 (2026-12-24) — Las mismas 12 preguntas con `gemini-helium` en bajo, 10 a la vez: 27 de 27 respuestas en 32 s (una por una, 216 s), sin «ocupado» y con calidad equivalente. Dos fallas halladas al leerlas y corregidas en las reglas: un reparto de horas que no sumaba (también pasaba con las instrucciones anteriores: 1 de 5) y decir que un dato falta en documentos que no leyó. Repetido: 5 de 5 repartos suman justo.
- L4 (2026-12-24) — Correcciones con Gemini: enumera las dos que ve y el comentario general, avisa de la que está en un campo que no puede ver, corrige solo el punto pedido e ignora una orden escondida en un comentario.
- L5 (2026-12-24) — Punta a punta en una copia de la base, con la cola y el worker reales: 11 pedidos juntos en 11,9 s, 10 a la vez como mucho. Memoria con 10 lecturas simultáneas y proveedor simulado: 277 MB con los tres PDF reales de la carrera y 1.340 MB con archivos de 32 MB.
- L6 (2026-12-24) — Gasto en la cuenta de Gemini del usuario: 54 respuestas, 586.231 tokens de entrada (157.839 en caché) y 35.651 de salida; a precio de lista, como mucho 0,92 USD.
