# Costo del asistente del docente

Objetivo: que el asistente del docente gaste menos sin perder calidad, y que se sepa cuánto gasta cada respuesta. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «claro, como hacemos eso, investiguemos primero articulos de google, de internet como crear una buena arquitectura para agentes y que sea barato». Tras ver la propuesta: «1. ok, y creemos una interfaz en admin, así mismo con el historial de cada chat, bien ordenado por periodo, facultad, carrera, usuario y demás / 2. ok / 3. ok / 4. Luego, veamos por ahora con gmini».
- S2 — Gasto completo de cada respuesta: tokens del chat, tokens de leer los PDF, caché y costo en dólares al precio del momento. También el de armar la ficha de cada documento. Una respuesta que falla conserva lo que ya gastó.
- S3 — Pantallas de Administración, en una sección «Asistente IA» del menú: «Gasto» (por período, facultad, carrera, docente o modelo, con su total) y «Chats» (lista con buscador, filtros y orden, y cada chat con sus preguntas, respuestas y costo). Solo Administración las ve.
- S4 — Ficha por documento: al subirlo, la IA anota los datos útiles con su página. El asistente mira la ficha y abre el PDF solo si falta algo. Amplía el índice que ya se guarda; no guarda el texto del PDF, que el usuario pidió quitar (`lectura-completa-documentos.md`, L5). La ficha se pide con una herramienta y no va en cada pregunta: en cada vuelta costaría más de lo que ahorra (L4).
- S5 — Memoria del chat: lo que se leyó de un PDF se recuerda en las preguntas siguientes del mismo chat, mientras ese archivo siga siendo el vigente.
- S6 — Transparencia (supuesto): como Administración podrá leer los chats, la guía de la pantalla del docente se lo dice.
- S7 — Sin cambios en la base: el gasto va en `mensajes_ia.contenido_mensaje` y la ficha en `documentos_apoyo.indice_documento`. Consecuencia: si un sílabo se reinicia o se elimina, sus chats y su gasto se borran con él, como hasta ahora. Finalizar un proceso los conserva.
- S8 — Comparar DeepSeek Flash con V4 Pro queda para después; por ahora se usa Gemini.

## Tasks

- [ ] T1 (S2) — gasto por respuesta y por ficha.
- [ ] T2 (S4) — ficha por documento.
- [ ] T3 (S5) — memoria del chat.
- [ ] T4 (S3, S6) — API y pantallas de Administración.
- [ ] T5 (S2–S6) — prueba real con Gemini y los PDF de Software, documentación y revisión independiente.
- [ ] T6 (S8) — comparación de modelos, aplazada.

## Log

- L1 (2026-12-24) — Artículos leídos: Google (caché de contexto, resolución de PDF, arquitectura de contexto en ADK, patrones de agentes), Anthropic (agentes eficaces, ingeniería de contexto, herramientas), OpenAI (guía de agentes), Manus y DeepSeek (caché). Coinciden en: un solo agente mientras alcance; documentos grandes fuera del pedido, con nombre y resumen; notas de lo leído; lo fijo primero para aprovechar la caché; medir y después probar modelos más baratos.
- L2 (2026-12-24) — Peso de cada parte, en tokens: instrucciones 3.393, herramientas 715, datos, campos y lista de documentos 846, malla completa 3.384, página de PDF 560 (los tres PDF reales de Software: 11.234, 14.594 y 19.074). Una pregunta normal da 2 vueltas y gasta unos 11.000 de entrada y 700 de salida.
- L3 (2026-12-24) — Costo medido por pregunta de chat: 1,7 centavos con `gemini-helium` en bajo y 0,5 con `deepseek-v4-pro` en alto, fuera de hora pico. En DeepSeek, el 70 % es salida, que incluye el razonamiento. Abrir un PDF con Gemini suma unos 3 centavos (calculado).
- L4 (2026-12-24) — Gemini solo aplica caché desde 4.096 tokens de parte fija y la nuestra mide unos 4.108. Prueba con 11 preguntas: agrandarla con la malla y las fichas sube la caché de 25 % a 50 %, pero el chat cuesta casi lo mismo (1,57 y 1,65 centavos). Con solo las fichas: 1,60 centavos y ningún documento abierto, contra 27 % de las preguntas hoy. Contando el PDF, de 2,46 a 1,60 centavos (35 % menos). Las fichas de la prueba eran simuladas y traían justo lo preguntado: en el uso real algunas preguntas sí abrirán el PDF.
- L5 (2026-12-24) — Estimado para toda la UEB (unos 280 docentes y 1.400 sílabos por periodo, 15 preguntas por materia y 3 por paralelo repetido): 620 USD con Gemini Helium, 175 con V4 Pro y 50 con Flash. La cantidad de preguntas es un supuesto.
