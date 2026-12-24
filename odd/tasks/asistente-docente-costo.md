# Costo del asistente del docente

Objetivo: que el asistente del docente gaste menos sin perder calidad, y que se sepa cuánto gasta cada respuesta. Rama: main. Pruebas: vitest (API, web y shared).

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «claro, como hacemos eso, investiguemos primero articulos de google, de internet como crear una buena arquitectura para agentes y que sea barato». Tras ver la propuesta: «1. ok, y creemos una interfaz en admin, así mismo con el historial de cada chat, bien ordenado por periodo, facultad, carrera, usuario y demás / 2. ok / 3. ok / 4. Luego, veamos por ahora con gmini».
- S2 — Gasto completo de cada respuesta: tokens del chat, tokens de leer los PDF, caché y costo en dólares al precio del momento. También el de armar la ficha de cada documento. Una respuesta que falla conserva lo que ya gastó.
- S3 — Pantallas de Administración, en una sección «Asistente IA» del menú: «Gasto» (por período, facultad, carrera, docente o modelo, con su total) y «Chats» (lista con buscador, filtros y orden, y cada chat con sus preguntas, respuestas y costo). Solo Administración las ve.
- S4 — Ficha por documento: al subirlo, la IA anota los datos útiles con su página. El asistente mira la ficha y abre el PDF solo si falta algo. Amplía el índice que ya se guarda; no guarda el texto del PDF, que el usuario pidió quitar (`lectura-completa-documentos.md`, L5). La ficha se pide con una herramienta y no va en cada pregunta: en cada vuelta costaría más de lo que ahorra (L4).
- S5 — Memoria del chat: lo que se leyó de un PDF se recuerda en las preguntas siguientes del mismo chat, mientras ese archivo siga siendo el vigente.
- S6 — Transparencia (supuesto): como Administración podrá leer los chats, la guía de la pantalla del docente se lo dice.
- S7 — El gasto va en `mensajes_ia.contenido_mensaje` y la ficha en `documentos_apoyo.indice_documento`, sin tablas nuevas. Los chats nunca se borran: si su sílabo se reinicia o se elimina (también al eliminar su paralelo o el proceso), el chat se conserva con su gasto y muestra un estado con lo que pasó, por qué y cuándo. Para eso, `sesiones_ia` tiene una columna, `silabo_anterior`, con los datos del sílabo que ya no existe. El docente empieza el sílabo nuevo con un chat vacío, como hasta ahora.
- S8 — Comparar DeepSeek Flash con V4 Pro queda para después; por ahora se usa Gemini.

## Tasks

- [x] T1 (S2) — gasto por respuesta y por ficha. Commits `551432c5` y `48f2f27b` (respuestas cortadas).
- [x] T2 (S4) — ficha por documento (`ver_fichas`). Commits `551432c5` y `48f2f27b` (segundo intento corto).
- [x] T3 (S5) — memoria del chat. Commit `551432c5`.
- [x] T4 (S3, S6) — API y pantallas de Administración. Commits `a4399954`, `b4a9c327`, `326d0223` y `35cefc08`.
- [x] T5 (S2–S6) — prueba real con Gemini y los PDF de Software, documentación (`temp/sistema.md`) y revisión independiente.
- [ ] T6 (S8) — comparación de modelos, aplazada.
- [x] T7 (S7) — conservar los chats con su estado: migración `20261224070000_conserva_chats_del_asistente`, los seis caminos que borran sílabos, API y pantallas. Commits `7856e8f0` y `9c5b70c2`.

## Log

- L1 (2026-12-24) — Artículos leídos: Google (caché de contexto, resolución de PDF, arquitectura de contexto en ADK, patrones de agentes), Anthropic (agentes eficaces, ingeniería de contexto, herramientas), OpenAI (guía de agentes), Manus y DeepSeek (caché). Coinciden en: un solo agente mientras alcance; documentos grandes fuera del pedido, con nombre y resumen; notas de lo leído; lo fijo primero para aprovechar la caché; medir y después probar modelos más baratos.
- L2 (2026-12-24) — Peso de cada parte, en tokens: instrucciones 3.393, herramientas 715, datos, campos y lista de documentos 846, malla completa 3.384, página de PDF 560 (los tres PDF reales de Software: 11.234, 14.594 y 19.074). Una pregunta normal da 2 vueltas y gasta unos 11.000 de entrada y 700 de salida.
- L3 (2026-12-24) — Costo medido por pregunta de chat: 1,7 centavos con `gemini-helium` en bajo y 0,5 con `deepseek-v4-pro` en alto, fuera de hora pico. En DeepSeek, el 70 % es salida, que incluye el razonamiento. Abrir un PDF con Gemini suma unos 3 centavos (calculado).
- L4 (2026-12-24) — Gemini solo aplica caché desde 4.096 tokens de parte fija y la nuestra mide unos 4.108. Prueba con 11 preguntas: agrandarla con la malla y las fichas sube la caché de 25 % a 50 %, pero el chat cuesta casi lo mismo (1,57 y 1,65 centavos). Con solo las fichas: 1,60 centavos y ningún documento abierto, contra 27 % de las preguntas hoy. Contando el PDF, de 2,46 a 1,60 centavos (35 % menos). Las fichas de la prueba eran simuladas y traían justo lo preguntado: en el uso real algunas preguntas sí abrirán el PDF.
- L5 (2026-12-24) — Estimado para toda la UEB (unos 280 docentes y 1.400 sílabos por periodo, 15 preguntas por materia y 3 por paralelo repetido): 620 USD con Gemini Helium, 175 con V4 Pro y 50 con Flash. La cantidad de preguntas es un supuesto.
- L6 (2026-12-24) — Fichas reales de los tres PDF de Software. El primer intento costó 0,49 USD y salió muy largo. Con el lector de Gemini en bajo y un pedido más corto: 0,21 USD las tres (0,061, 0,098 y 0,048), una sola vez por documento. De los datos por asignatura el asistente ve solo los de la suya.
- L7 (2026-12-24) — Ocho preguntas reales con esas fichas, todas bien contestadas: cinco solo con la ficha (1,5 a 2,6 centavos) y tres abrieron el PDF (3,8, 5,8 y 6,0). Punta a punta en una copia de la base, tres preguntas seguidas en un chat: con la ficha 1,4 centavos, abriendo el PDF 6,4 y una repregunta sobre lo mismo 0,8, contestada de memoria sin abrirlo. Administración mostró los tres costos y su suma.
- L8 (2026-12-24) — Revisión independiente de los commits: cinco avisos. Cuatro corregidos: el gasto por docente enlazaba por nombre y no por persona; una respuesta cortada del proveedor se paga y no se sumaba; una ficha demasiado larga podía dejar el documento sin ficha; y las instrucciones que Administración haya guardado podían nombrar la herramienta anterior. El quinto no aplica: la barra de filtros los aplica sola a los 400 ms, como en las demás listas.
- L9 (2026-12-24) — Corrida completa: API 3.301, web 1.986 y shared 485, en verde; después de los arreglos, las 846 afectadas. Gasto en Gemini de toda la tarea: 1,08 USD.
- L10 (2026-12-24) — En local quedó elegido Gemini Helium en bajo, por S8. Pendiente al desplegar: correr una vez `pnpm --filter api documents:index` para armar las fichas de los documentos ya subidos.
- L11 (2026-12-24) — Al preguntarle si los chats debían conservarse cuando el sílabo se reinicia o se elimina, el usuario respondió: «Con respecto a la desición, no, no debería eliminarse, pero si debe salir como un estado de lo que pasó, porque para eso sirve las sesiones con el agente, entonces debe conservarse». Se reescribe S7 y se abre T7.
- L12 (2026-12-24) — Diseño: una columna, `sesiones_ia.silabo_anterior` (jsonb), que solo se llena cuando el sílabo deja de existir, y la llave a `silabos` en `RESTRICT`. Ensayo en una copia de la base, con las funciones reales: 8 chats, 8 preguntas y 0,08 USD antes y después de los seis casos, y también tras eliminar el proceso y el período. La base se niega a borrar un sílabo con chats sin conservarlos.
- L13 (2026-12-24) — La revisión independiente vio que `fusionar-carreras.sql` borra una carrera y habría escondido sus chats conservados. Corregido en el guion y en la consulta, que usa el nombre guardado si la carrera ya no está; probado con el guion real. Corrida completa: API 3.309, web 1.991 y shared 488, en verde.
- L14 (2026-12-24) — Desplegado por pedido del usuario («aplica la migracion y pushea en prod»): respaldo, ensayo con los datos reales, migración aplicada y registrada en producción, y después el push de `be6aece6`. Comprobado con la versión nueva en línea: 5 sílabos, 3 chats y 12 mensajes, los mismos de antes. Queda sin aplicar en producción `20261222180000_sin_extension_vector`, anterior y sin efecto allí (la extensión es de otro usuario). No hace falta `documents:index`: en producción no hay documentos de apoyo.
