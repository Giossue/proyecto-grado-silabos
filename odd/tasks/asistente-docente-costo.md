# Costo del asistente del docente

Objetivo: que el asistente del docente gaste menos sin perder calidad, y que se sepa cuánto gasta cada respuesta. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «claro, como hacemos eso, investiguemos primero articulos de google, de internet como crear una buena arquitectura para agentes y que sea barato». Respondía a la propuesta de que el asistente recuerde lo que ya leyó y registre los tokens de los PDF.
- S2 — Propuesta pendiente de su visto bueno: registrar el gasto completo de cada respuesta (chat, PDF y caché); una ficha por documento con los datos útiles y su página, para abrir el PDF solo si falta el dato; y recordar dentro del chat lo que se leyó de un PDF.
- S3 — La ficha amplía el índice que ya se guarda. No guarda el texto del PDF, que el usuario pidió quitar (`lectura-completa-documentos.md`, L5).
- S4 — Comparar DeepSeek Flash con V4 Pro usando las mismas preguntas de prueba, cuando la cuenta tenga saldo.

## Tasks

- [ ] T1 (S2) — registro del gasto por respuesta.
- [ ] T2 (S2, S3) — ficha por documento.
- [ ] T3 (S2) — notas de lo leído dentro del chat.
- [ ] T4 (S4) — comparación de modelos.

## Log

- L1 (2026-12-24) — Artículos leídos: Google (caché de contexto, resolución de PDF, arquitectura de contexto en ADK, patrones de agentes), Anthropic (agentes eficaces, ingeniería de contexto, herramientas), OpenAI (guía de agentes), Manus y DeepSeek (caché). Coinciden en: un solo agente mientras alcance; documentos grandes fuera del pedido, con nombre y resumen; notas de lo leído; lo fijo primero para aprovechar la caché; medir y después probar modelos más baratos.
- L2 (2026-12-24) — Peso de cada parte, en tokens: instrucciones 3.393, herramientas 715, datos, campos y lista de documentos 846, malla completa 3.384, página de PDF 560 (los tres PDF reales de Software: 11.234, 14.594 y 19.074). Una pregunta normal da 2 vueltas y gasta unos 11.000 de entrada y 700 de salida.
- L3 (2026-12-24) — Costo medido por pregunta de chat: 1,7 centavos con `gemini-helium` en bajo y 0,5 con `deepseek-v4-pro` en alto, fuera de hora pico. En DeepSeek, el 70 % es salida, que incluye el razonamiento. Abrir un PDF con Gemini suma unos 3 centavos (calculado).
- L4 (2026-12-24) — Gemini solo aplica caché desde 4.096 tokens de parte fija y la nuestra mide unos 4.108. Prueba con 11 preguntas: agrandarla con la malla y las fichas sube la caché de 25 % a 50 %, pero el chat cuesta casi lo mismo (1,57 y 1,65 centavos). Con solo las fichas: 1,60 centavos y ningún documento abierto, contra 27 % de las preguntas hoy. Contando el PDF, de 2,46 a 1,60 centavos (35 % menos). Las fichas de la prueba eran simuladas y traían justo lo preguntado: en el uso real algunas preguntas sí abrirán el PDF.
- L5 (2026-12-24) — Estimado para toda la UEB (unos 280 docentes y 1.400 sílabos por periodo, 15 preguntas por materia y 3 por paralelo repetido): 620 USD con Gemini Helium, 175 con V4 Pro y 50 con Flash. La cantidad de preguntas es un supuesto.
