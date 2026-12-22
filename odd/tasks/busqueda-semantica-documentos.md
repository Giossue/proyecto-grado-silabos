# Búsqueda por significado en los documentos de apoyo

Objetivo: que el asistente del docente encuentre lo que dicen los documentos de apoyo aunque la pregunta use otras palabras. Se cortan por su estructura, se guardan sus vectores en PostgreSQL (pgvector) y se buscan por cercanía. Solo PDF y Word. Rama: main. Pruebas: vitest (API y web).

## Specs

- S1 — Pedido del usuario (2026-12-20), textual: «quisiera cambiar el comportamiento de los documentos de apoyo, dime, hay alguna manera de tener buenos embeddings con su buen chunking, overchunking y reranking, etc […] podríamos usar pgvector para almacenarlo verdad?».
- S2 — Pedido del usuario (2026-12-20), textual: «quitemos lo de excel, por ahora solo pdfs y words, nada más». Subir o reemplazar un `.xls` o `.xlsx` como documento de apoyo se rechaza con su mensaje y se quita el código que solo servía para leerlos. Los Excel de importación masiva (malla, carreras, usuarios, docentes) no cambian.
- S3 — Pedido del usuario (2026-12-20), textual: «quisiera que investigues buenas practicas para hacer rags y eso y lo complementes y ahi si empieces».
- S4 — Pedido del usuario (2026-12-20), textual: «para las talas deberíamos hacer que la escriba en HTML». Toda tabla se guarda en HTML, con sus celdas combinadas.
- S5 — Corte por estructura, sin IA: por títulos, «Art. N» e incisos; nunca parte una fila; repite el encabezado de la tabla en cada trozo y cuando sigue en otra página; cada trozo es de una sola página, porque de ahí sale la cita.
- S6 — Cada trozo guarda su sección (ruta de títulos) en `seccion_fragmento` y su vector en `vector_fragmento vector(1024)`. Dos columnas en `fragmentos_documento_apoyo`, sin tablas nuevas.
- S7 — El vector se calcula solo sobre el texto del trozo, sin etiquetas (anteponer título y sección empeoró la prueba, L3). Modelo: `Snowflake/snowflake-arctic-embed-l-v2.0` (Apache-2.0, 1.024 números), elegido con las pruebas de L2. Los trozos y las preguntas usan siempre el mismo modelo.
- S8 — La búsqueda es exacta (sin índice aproximado) y filtra por carrera, documento vigente y «Lo lee la IA» dentro de la misma consulta.
- S9 — Si el servicio de embeddings no contesta, la búsqueda usa las palabras, como hasta ahora; un documento sin vectores se sigue encontrando por palabras y sus vectores se vuelven a intentar.
- S10 — Un extra (frase de contexto escrita por IA, reranker, fusión con palabras) entra solo si mejora las preguntas de prueba.

## Buenas prácticas revisadas

| Práctica | Fuente | Decisión |
|---|---|---|
| Cortar por estructura y no por tamaño fijo | [arXiv 2603.06976](https://arxiv.org/html/2603.06976), 36 estrategias comparadas | Sí (S5) |
| Solape entre trozos | Sin evidencia clara en lo revisado | No: `leer_paginas_documento` une los trozos y el texto saldría repetido |
| Contexto delante de cada trozo | [Anthropic](https://www.anthropic.com/engineering/contextual-retrieval): 35 % menos fallos; medición propia de ellos | No: en la prueba ni el título y la sección ni la frase escrita por IA mejoraron (L3) |
| Reranker | Misma fuente: más mejora al sumarlo | No: no mejoró de forma clara y pide otro modelo en CPU (L3) |
| Búsqueda exacta en tablas pequeñas y filtro de permisos dentro de la consulta | [pgvector en DigitalOcean](https://docs.digitalocean.com/products/vector-databases/postgresql/concepts/vector-search/) | Sí (S8) |
| Permisos por origen y desconfiar del texto recuperado | [OWASP LLM, vectores y embeddings](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/) | Sí: por carrera; el documento es dato y no orden (ya estaba en las instrucciones) |
| Medir con preguntas y respuestas conocidas | Varias | Sí (T3 y T8) |

## Tasks

- [x] T1 (S2) — quitar Excel de los documentos de apoyo (API, textos y pruebas).
- [x] T2 (S4, S5) — cortador por estructura y lectura en Markdown.
- [x] T3 (S10) — medir con el cortador real: frase de contexto, reranker y cuántos trozos entregar.
- [x] T4 (S6) — migración local y `schema.prisma`; PostgreSQL de `compose.yaml` con pgvector.
- [x] T5 (S7) — servicio de embeddings (Text Embeddings Inference), su cliente y su configuración.
- [x] T6 (S7, S9) — trabajo que guarda los vectores al leer un documento, con reintento de los que falten.
- [x] T7 (S8, S9) — búsqueda por significado en `teacherDocuments.ts`, con respaldo por palabras.
- [~] T8 — prueba completa en local, `temp/sistema.md`, revisión independiente y producción (migrada y subida, L4). Falta medir la velocidad de los vectores en la CPU de producción.

## Log

- L1 (2026-12-20) — conversación previa: el usuario pidió algo fácil, parecido a su flujo de n8n con la tabla `documents` de Supabase. Se comparó con la documentación de Supabase: el sistema ya tiene su diseño de dos tablas (`documents` y `document_sections` equivalen a `documentos_apoyo` y `fragmentos_documento_apoyo`), así que no se crea otra.
- L2 (2026-12-20) — evidencia previa, con GPU local y los documentos de la carrera de Software.
  - 30 preguntas, 3 PDF: Arctic pone la respuesta primera en 22, bge-m3 en 20, embeddinggemma-2 en 19, pplx-embed-v1-0.6b en 18; la búsqueda de hoy, en 9. Los cuatro modelos quedan casi empatados.
  - 50 preguntas nuevas, 3 PDF y 3 Excel, vectores guardados en pgvector (`prueba_embeddings`): la respuesta está entre los 8 primeros trozos en 35 con la búsqueda de hoy, 46 con vectores y el corte de hoy, 47 con el corte mejorado. Respuestas de DeepSeek correctas (revisadas a mano): 41, 43 y 45, con 32.000, 26.000 y 10.000 caracteres de contexto.
  - Sumar la búsqueda por palabras a los vectores no mejoró. Los vectores también encuentran «SW-P7-037» y «Art. 5».
  - Fallo del sistema encontrado: la lectura de Excel descarta celdas vacías y el asistente contestaba mal el día de un examen. Se resuelve al quitar Excel (S2).
- L3 (2026-12-20) — T1 a T7 en local, con el cortador real y 68 preguntas sobre los tres PDF (guardadas en `temp/preguntas-busqueda-documentos.json`: pregunta, palabras clave que escribe DeepSeek, documento y expresión que localiza la respuesta).
  - Qué texto vectorizar, respuesta en 1.er lugar / entre 3 / entre 8: solo el texto 48/60/64; título y sección delante 42/56/64; con frase de contexto escrita por IA 45/60/65; reranker `bge-reranker-v2-m3` sobre lo anterior 48 a 49/57 a 61/63 a 65. Ninguno supera con claridad al texto solo: entra lo más simple (S10).
  - Con el código del sistema en una copia de la base: 47/60/64 de 68, 10 ms por pregunta y unos 7.000 caracteres para el asistente. El respaldo por palabras, con el corte nuevo: 39/51/57. Tras las correcciones de la revisión: 47/59/64.
  - Revisión independiente (`/code-review medium`), 12 observaciones. Corregidas: tablas de una sola fila que se perdían; membretes borrados sin aviso (se guardan una vez); celdas combinadas a lo alto al partir una tabla; encabezado ajeno en una tabla nueva; referencias a artículos que cortaban párrafos; capítulos equivocados en anexos; `__` y barras invertidas en enlaces y correos; filas larguísimas; vectores en una cola propia (`vectores`); trozos sin vector intercalados y no al final; `documents:index` recupera documentos sin leer. La de anteponer título y sección no se aplica: contradice la medición, y se corrigió S7.
  - Camino completo con el worker real en local (PDF y Word): lectura, corte, vectores e índice solos; la conexión con el servicio se cortó una vez por `localhost` y el trabajo se recuperó en el reintento. Se añadió un reintento inmediato y `EMBEDDINGS_URL` usa `127.0.0.1` en local.
  - Suites: API 3.249; web, lo afectado (249).
- L4 (2026-12-20) — producción, con autorización del usuario: pgvector 0.8.6 ya estaba instalado; respaldo, ensayo en una copia local y `prisma migrate deploy` de `20261221090000_vectores_documentos_apoyo`; push de `3a8ec306` y `45207834`. No había documentos de apoyo que volver a leer.
- L5 (2026-12-22) — se quita la búsqueda por significado (S1, S6 a S10 sin efecto; quedan el corte por estructura, S4, S5 y el índice). En producción el servicio de embeddings pedía unos 11,5 de 15 GB al arrancar, el kernel lo mataba y llevaba 2.418 reinicios; con eso el Swarm del servidor perdió el heartbeat y el sitio cayó. Usuario, textual: «ya no me da mucha seguridad ese embedding... podemos buscar otra manera?» y «ok, quitalo porfa». Queda la búsqueda por palabras (39/51/57 de 68 frente a 47/59/64, L3). Migración `20261222000000_sin_vectores_documentos_apoyo`; la extensión pgvector se queda instalada.
- L6 (2026-12-22) — se probó volver a los vectores con la API de Gemini y se descartó antes de subirlo. Usuario, textual: «No, quitemos lo de vectores y demás».
  - Reglamento de Evaluación (52 trozos, 20 preguntas), respuesta 1.ª / entre 3 / entre 8: búsqueda por palabras 11/14/16; `gemini-embedding-2` 16/20/20.
  - Proyecto de carrera (34 páginas, 18 preguntas), respuestas correctas: agente `deepseek-v4-pro` con búsqueda por vectores 17, unos 7 s y 0,004 USD por pregunta; PDF completo a `deepseek-flash` (Files API) 18, unos 2 s y 0,0002 USD con caché; PDF completo a `gemini-helium` 18, de 5 a 20 s y 0,03 USD.
  - Con pocos documentos por carrera, leer el archivo completo rinde al menos igual que los vectores. Falta medirlo con varios documentos a la vez.
