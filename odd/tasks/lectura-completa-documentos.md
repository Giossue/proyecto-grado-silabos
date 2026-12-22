# El asistente lee completos los documentos de apoyo

Objetivo: que el asistente del docente conteste sobre los documentos de apoyo leyéndolos enteros, con DeepSeek o con Gemini, y que Administración elija cuál en pantalla. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Pedido del usuario (2026-12-22), textual: «o sea, añade la opción con gemini, tengamos las 2 opciones». Antes: «No, quitemos lo de vectores y demás».
- S2 — Un solo desplegable bajo el interruptor del asistente, con DeepSeek o Gemini, que vale para todo: conversar, leer documentos y armar índices (cambio del usuario, L7). El modelo y el razonamiento también se eligen ahí (cambio del usuario, L8); las claves siguen en el servidor.
- S3 — La herramienta `leer_documentos` (números de documento y pregunta) usa la misma IA elegida y recibe la respuesta con sus páginas.
- S4 — Se manda el PDF, no texto guardado (cambio del usuario, L5). Gemini lo recibe dentro del pedido con `store: false`; DeepSeek exige subirlo a su Files API y queda allí hasta 7 días.
- S5 — Una opción sin clave en el servidor sale apagada. Si el lector elegido no tiene clave o falla, no se usa el otro por su cuenta: el asistente dice que no pudo consultar los documentos.
- S6 — Tope de 40 MB por lectura (supuesto). El asistente elige qué leer por el título y el resumen de cada documento, que la IA arma una vez al subirlo.

## Tasks

- [x] T1 (S3–S6) — lector (`documentReader.ts`), herramienta, instrucciones y pruebas de la API.
- [x] T2 (S2, S5) — ajuste `teacher_assistant.document_reader`, pantalla, guía y pruebas.
- [~] T3 — prueba real con los dos lectores, `temp/sistema.md`, revisión y producción (`GEMINI_API_KEY` en Dokploy).
- [x] T4 (S4–S6) — quitar el texto guardado (tabla, búsqueda, páginas, LiteParse y OCR), índice desde el PDF y migración `20261222150000_sin_texto_documentos_apoyo`.
- [x] T5 (S2, S3) — IA general: ajuste `teacher_assistant.provider`, pasarela de Gemini, desplegable y pruebas.
- [x] T6 (S2) — modelo y razonamiento en la ventana «Modelo de IA»; del servidor solo se leen las claves y `AI_TIMEOUT`.

## Log

- L1 (2026-12-22) — medición previa con guía, proyecto de carrera y reglamento juntos, como texto con páginas (216.000 caracteres): `deepseek-flash` 24 de 24, 4 s y unos 0,0004 USD por pregunta con caché (0,01 sin ella); `gemini-helium` 6 de 6, 7 s y unos 0,08 USD. Los dos citan la página y avisan de la contradicción de 17 y 20 convenios.
- L2 (2026-12-22) — T1 y T2 hechas. Prueba real con el asistente completo (`runTeacherAssistant`, `deepseek-v4-pro`) y los tres PDF: con los dos lectores elige `leer_documentos` por su cuenta, cita la página y avisa de la contradicción de convenios; de 11 a 20 s por respuesta. Falta la revisión y producción (`GEMINI_API_KEY` en Dokploy; sin migración).
- L3 (2026-12-22) — revisión independiente (`/code-review low`): el lector podía agotar el tiempo de la respuesta; ahora los dos intentos comparten un tope y se reservan 30 s. Subido en `e11c37ec` y publicado en producción con DeepSeek. Falta `GEMINI_API_KEY` en Dokploy (la pone el usuario) y probarlo allá con un documento real.
- L4 (2026-12-22) — pedido del usuario, textual: «quería ver que tal lee los pdfs ambos modelos como tal, puedes hacer una prueba sin el OCR». PDF enviados tal cual, los tres sin capa de texto y sin nuestro lector: foto de la malla (10 preguntas), reglamento convertido en escaneo (8), y gráfico, diagrama y tabla como imagen (4).
  - `gemini-helium`: 10, 8 y 4 (22 de 22), de 5 a 18 s, unos 0,01 USD por pregunta.
  - `deepseek-flash` con `rich_layout_recognition`: 6, 8 y 4 (18 de 22), de 1 a 3 s. En la malla no ve las horas de cada asignatura ni los colores; lo dice, no inventa.
  - `deepseek-flash` con `text_recognition`: 6, 7 y 1 (14 de 22; una falló por conexión). No ve gráficos ni diagramas.
  - En la app se envía el texto guardado, no el PDF: una imagen dentro de una página con texto se pierde (el OCR solo lee páginas sin texto).
- L5 (2026-12-22) — pedido del usuario, textual: «Entonces, deshagamonos del almacenamiento del texto de los pdfs» y, tras explicarle cómo elige el agente y proponerle conservar solo el índice, «ahhh ok, ya entiendo, borra nomás eso, sigamos nomás». Se le avisó que se van la búsqueda, el OCR y el respaldo si la IA falla.
  - Prueba real con los tres PDF y la foto de la malla titulada «Resolución 045»: los dos lectores arman el índice (12 a 43 s); el asistente la reconoce por su resumen. Con Gemini lee 64 horas y 4 créditos de la foto; con DeepSeek dice que no aparece, sin inventar.
  - Subido en `60a0fe98` y `fbfde755` (este quita el OCR); revisión independiente sin pendientes. Producción: respaldo, ensayo en copia y migración aplicada con las tablas vacías. Falta probarlo allá con un documento real y `GEMINI_API_KEY` en Dokploy.
- L6 (2026-12-22) — pedido del usuario, textual: «en las instrucciones del agente del asistente puedes mejorar el prompt o ya lo hiciste?». Cambios: usa los documentos también antes de sugerir evaluación, metodología, habilidades blandas, perfil o conducta ética; no repite una lectura que no encontró el dato; da las dos versiones si hay contradicción; la malla del sistema vale más que la de un documento; responde solo lo que se preguntó cuando es algo puntual (sin tope de frases: el tope quitado el 2026-12-09 producía «;»); un ejemplo con documento.
  - Comparación con las mismas 10 preguntas (`deepseek-v4-pro`, lector DeepSeek): de 20,7 a 17,4 s, de 2,4 a 2,1 pasos y de 703 a 422 caracteres, sin fallos. Después se ajustaron dos casos (campo que no ve y objetivo general) y se repitieron cinco preguntas dos veces.
- L7 (2026-12-22) — pedido del usuario, textual: «Sería un solo desplegable como tiene la hora, debe ser un desplegable abajo del toggle con deepseeek o gemini, y es de manera general». El ajuste anterior (`document_reader`) no llegó a guardarse en ninguna base; no hay migración.
  - Asistente completo con `gemini-helium`, 5 preguntas: 5 de 5 (lee 64 horas en la foto de la malla), de 5 a 27 s con razonamiento `low` y de 18 a 45 s con `high`, sin mejor resultado: queda `low`.
  - Internet con Gemini: probado y no incluido. `google_search` respeta `site:`, pero obliga a mostrar sus sugerencias, y `url_context` bloqueó 4 de 5 páginas por derechos. Hoy no hay páginas confiables guardadas.
- L8 (2026-12-22) — pedido del usuario, textual: «y si mejor eso del razonmiento lo dejamos para que lo configure desde la interfaz el admin? igual que la base url, model, driver me imagino, y solo quede la apikey y el timeout». Entre tres propuestas eligió «IA, modelo y razonamiento»: la base URL queda fija en el código, porque cambiarla mandaría la clave y los documentos a otro servidor. Reemplaza la decisión anterior de no configurar el modelo en pantalla.
  - Los 17 casos (V4 Pro, Flash, Helium y Neon en todos sus niveles) consultan una herramienta y contestan bien con los proveedores reales.
  - Respuesta pesada con las instrucciones y herramientas reales: Flash 10 s, Helium 16 s, Neon 19 a 24 s, V4 Pro 40 s en alto y 45 s en máximo. Por eso `AI_TIMEOUT` pasa de 60 a 90 s.
  - En producción DeepSeek respondía sin razonar porque `compose.dokploy.yaml` no pasaba `AI_REASONING_EFFORT`; ahora razona en alto de fábrica, como en local.
