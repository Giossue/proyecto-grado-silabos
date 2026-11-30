# Asistente de la plantilla en JSON (pendiente, para luego)

Estado: **pendiente, sin empezar**. El asistente de la plantilla dejará de escribir HTML y usará el mismo JSON en español que «Plantilla como JSON».
Rama: main (commit local tras verificar; sin push salvo que se pida). Pruebas: vitest en `api`. Viene de `odd/tasks/json-plantilla-sin-html.md` (era su T4), ya entregado en f5062f7.

## Specs

- S1 — El asistente de la plantilla escribe el contenido en el JSON en español (mismo traductor, nombres, colores, estilos y errores) en vez de `contenido_html`. Incluye sus herramientas, sus instrucciones y los ejemplos de `escenarios.json`. Lee y escribe también las tablas en ese formato (`ver_tabla`, `escribir_tabla`). Pedido: «porque mejor no hacemos que el agente como tal forme el JSON, en vez de que escriba el html».
- S2 — Antes de quitar el HTML, comparar ambos formatos con la IA real: tamaño y aciertos, sobre todo en tablas grandes. Si el JSON sale peor, decírselo al usuario y que decida.
- S3 — Los JSON anteriores con HTML se siguen importando. Las propuestas y el historial ya guardados no cambian. Sin migración.

**Autorización pendiente (S2):** la comparación envía pedidos con contenido de la plantilla al proveedor de IA configurado (DeepSeek, según el código), usa la clave `AI_API_KEY` de `.env.local` y gasta llamadas. Al 2026-11-30 **no está autorizada** («por ahora no»). Hay que pedirla de nuevo antes de hacer cualquier llamada.

## Tasks

- [ ] T1 (S1, S3) — herramientas, instrucciones y ejemplos del asistente en JSON, con pruebas sin IA real (RED primero).
- [ ] T2 (S2) — comparación con la IA real, solo con autorización explícita; quitar el HTML según el resultado.

## Log

- L1 (2026-11-30) — «una duda, porque mejor no hacemos que el agente como tal forme el JSON, en vez de que escriba el html en […] ??». Se recomendó hacerlo después del traductor. Respuesta: «si, y luego empieza ya como tal con la tarea».
- L2 (2026-11-30) — Medido sin IA sobre el contenido de los 23 campos oficiales (caracteres que viajan como argumento): HTML 5778, JSON 6911 (+20 %); en la tabla que más crece (`contribucion_perfil`), 583 frente a 864 (+48 %). Los catálogos de colores y estilos suman 62.
- L3 (2026-11-30) — Se pidió la autorización de S2. Respuesta: «por ahora no, pero dejalo pedniente para luego en un md».
- L4 (2026-11-30) — Dónde mirar al retomarlo (en `apps/api/src/server/`):
  - `ai/templateTools.ts`: parámetro `contenido_html` en `agregar_campo` y `cambiar_contenido_campo`.
  - `ai/assistantDraft.ts`: `field` devuelve `contenido_html` (`documentLines`), `content` lo lee (`documentFromHtml`), y `table`/`writeTable` usan `exportedBlock` y `shortBlock`, con el diseño en HTML.
  - `ai/resources/escenarios.json` (ejemplos con HTML) y `ai/templateKnowledge.json` (explica la forma corta).
  - El traductor ya existe: `configuration/templateNotation.ts` (`encodeElements`, `decodeContent`, `notationNames`) y `notationBlock` en `configuration/templateShortForm.ts`. Los colores y estilos con nombre se resuelven antes de traducir (`withoutCatalogs`), así que el asistente tendrá que recibirlos.
  - El asistente valida los colores contra una paleta (`outsidePalette`); su mensaje de error nombra los `#RRGGBB`.
  - Al terminar, actualizar en `docs/sistema.md` el punto «Asistente de IA y tablas en forma corta».
  - Siguiente: T1, cuando el usuario lo pida.
