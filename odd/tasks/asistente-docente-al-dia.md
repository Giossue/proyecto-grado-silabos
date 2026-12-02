# Asistente del docente al día

Objetivo: que el asistente del docente entienda los cambios recientes (listas, ayudas, banco de opciones, secciones en orden, campos de elegir), sin límite diario de pedidos y con «Nuevo chat». Rama: main (el usuario decide commit y push). Pruebas: vitest (`apps/api`, `apps/web`).

## Specs

- S1 — Listas (A2): al leer `objetivos_especificos`, `resultados_aprendizaje` y la columna de resultados de `unidades`, cada entrada va numerada y las vacías se marcan como vacías, para que el modelo vea el emparejamiento objetivo N ↔ resultado N ↔ unidad N. Las instrucciones explican esos enlaces (mismo número de resultados que de objetivos; el resultado N se copia solo a la unidad N) y los límites (1 a 8 entradas, 1000 caracteres por entrada).
- S2 — Ayudas (A3): la ayuda de cada campo (`help`/`field_help`) y la ayuda de las entradas de una lista llegan al modelo (catálogo y `leer_campos`). Se corrige la regla de las instrucciones que prohíbe proponer en correquisitos: si la ayuda dice qué escribir (p. ej. «Si la asignatura no tiene correquisitos, escriba «Ninguno».»), la sigue.
- S3 — Banco de opciones (A4): `leer_campos` devuelve, por campo o columna, las opciones del banco de la carrera marcadas para ese destino; el modelo puede recomendarlas o usarlas como base y dice que vienen de Coordinación.
- S4 — Secciones en orden (A5): el asistente sabe qué campos obligatorios del docente están vacíos y cuál es la primera sección incompleta (misma regla que el formulario: campo obligatorio del docente, visible, sin texto); el formulario solo deja avanzar una sección a la vez, así que recomienda primero lo que falta en esa sección y lo dice si propone algo de una sección todavía cerrada.
- S5 — Propuestas por entrada (B): el asistente puede proponer texto para una entrada concreta de una lista («Objetivo 2», «Resultado 3»). La tarjeta dice para qué entrada es. Pedido del usuario, textual: «menos que el agente lo copie en esa entrada, me dijeron que sea manual, copiar y pegar nomás». Sin botón de aplicar: solo «Copiar».
- S6 — Campos de elegir (C): el asistente conoce las opciones de `nombre_campus` y del nivel de contribución (ALTA/MEDIA/BAJA) de la tabla 9 y las sugiere en su mensaje (no como propuesta). Lee el nivel elegido de cada fila de forma legible.
- S7 — Limpieza (D): `profileTemplates` deja de leer los valores por materia (`subjectValues`, `teacherOptions`, `legacyTemplateOf`), que ya no existen tras `20261202170000_borrar_valores_por_materia`. El formulario del docente se comporta igual.
- S8 — Sin límite: «quitemos el limite de mensajes de IA». Se quita el límite diario de pedidos del asistente del docente (`teacherQuota.ts`, `LIMIT_REACHED`, «Le quedan N pedidos hoy»).
- S9 — Nuevo chat: «manejemos que pueda crear un nuevo chat». El docente puede empezar un chat nuevo en su sílabo: se cierra la sesión abierta (`sesiones_ia.cerrada_en`) y el siguiente pedido abre otra, como «Nuevo chat» del asistente de la plantilla. Sin migración.

## Tasks

- [x] T1 (escritor; motivo: paralelismo con T2) — S1–S7: contexto, herramientas, instrucciones y tarjeta de propuesta. 14 pruebas que sembraban valores por materia reescritas.
- [x] T2 (escritor; motivo: paralelismo con T1) — S8–S9: límite y nuevo chat (API y panel). Verde: api tsc, ai+syllabus 277 pruebas; web tsc, 170 pruebas.
- [x] T3 (inline) — Docs, guía y ayuda de pantalla; suite completa (api 3072, web 1703); navegador.

## Log

- L1 (2026-12-02) — Pedido: «A hasta D / menos que el agente lo copie en esa entrada, me dijeron que sea manual, copiar y pegar nomás / y quitemos el limite de mensajes de IA y manejemos que pueda crear un nuevo chat». A–D según la revisión del asistente (Engram `ai/asistente-docente-brechas-2026-12`).
- L2 (2026-12-02) — T2 listo: `DELETE teacher/syllabi/{syllabus}/assistant` cierra la sesión (422 `chat` con respuesta en preparación); sin límite diario (`teacherQuota.ts` borrado). Padre: ruta en `apiRoutes.json` (238), docs y ayuda de pantalla.
- L3 (2026-12-02) — Navegador: con el worker viejo la IA decía que los objetivos «no admiten propuestas»; el worker corre `dist` (hace falta `nest build` y reiniciar `silabos-worker`). Además las instrucciones aclaran que una sección cerrada admite propuestas, que un texto pedido va como propuesta en su destino y que el campus se elige por el nombre exacto de una opción. Resultado: propuestas «Objetivo 2» y «Resultado 2» solo con «Copiar»; campus «Matriz Dr. Gabriel Galarza López».
