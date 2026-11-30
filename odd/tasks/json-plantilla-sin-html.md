# JSON de la plantilla sin HTML, en español y con catálogos

«Plantilla como JSON» deja de usar HTML: todo en español, con tipos, colores y estilos con nombre. Lo guardado no cambia.
Rama: main (commit local tras verificar; sin push salvo que se pida). Pruebas: vitest en `api` y `web`. Código en `apps/api/src/server/configuration/`.

## Specs

Muestra aprobada: `temp/muestra-plantilla/unidades.json` (tabla de unidades; fuera de git, no borrar). Es la referencia de forma y nombres.

- S1 — La exportación no escribe HTML (ni etiquetas ni atributos `data-`) ni claves en inglés, salvo `$schema`. Aplica a todo: contenido de las secciones y `diseño` de las tablas, también cuando un bloque sale en forma completa (hoy `exportedBlock` usa ahí `label`, `value`, `layout`). Pedido: «claro, que sea todo en español», «pensado a MUUUY a futuro, para crear cualquier configuracion en el documento».
- S2 — Nombres estándar de la muestra. Pedido: «pero más estandar, porque poner "ocupa_columnas" se escucha bobo, pero me gusta la idea».
  - Diseño: `{"tipo":"tabla","filas":[{"celdas":[…]}]}`, `{"tipo":"parrafo"}`, `{"tipo":"repeticion","por":"unidades","contenido":[…]}`.
  - Celda: `columnas_combinadas`, `filas_combinadas`, `estilo`, y uno de `texto`, `campo`, `variable`, `numeracion`, `contador`, `suma`, `opcion`; con varias piezas, `contenido: [..]`.
  - Fila: `repetir_por`, `color_alterno`.
  - Datos de una tabla: `tipo`, `titulo`, `minimo`, `maximo`, `inicial`, `mensaje_error`, `campos`, `decimales`, `opciones`, `visible_si` (reemplazan `filas: "1-8"`, `al_empezar`, `columnas`, `error`, `solo_si`).
- S3 — Catálogos: `colores` (nombre → `#RRGGBB`) y `estilos` (nombre → `es_encabezado`, `fondo`, `color_texto`, `negrita`, `alineacion`: `izquierda|centro|derecha|justificado`, y lo demás que tenga una celda o un texto) definidos una sola vez y usados por nombre. El catálogo de tipos (datos, elementos del diseño, contenido de celda) va una sola vez en `plantilla.schema.json` y en la documentación, no en cada archivo. Pedido: «crear un catalogo de tipos de datos… como tablas, tablas repetibles, texto, condicional, como el de si, no. y como un catalogo de colores para usarlo en todo».
- S4 — Sin pérdidas: para cualquier plantilla válida, importar el JSON nuevo da lo mismo que importar el anterior en HTML (comparación canónica del documento normalizado, las definiciones de tablas y el resto). Se prueba con la plantilla oficial, la guardada en local y casos para cada elemento. Si algo no se puede expresar, la exportación no lo pierde en silencio.
- S5 — La importación sigue aceptando los JSON anteriores (HTML, forma completa, nombres en inglés). Los errores del formato nuevo salen en español con la ruta en español. Un color o estilo sin definir se rechaza sin cambiar nada.
- S6 — No cambian la base, los sílabos, el editor visual, la vista previa, el PDF ni el Word. Sin migración.
- S7 — `plantilla.schema.json` describe el formato nuevo (y sigue admitiendo los anteriores); `officialTemplate.json` se escribe en el formato nuevo y da la misma definición que hoy; actualizar `docs/sistema.md` (punto «JSON de la plantilla») y las guías que mencionen HTML.
- S8 — Paso final, después de T1–T3: el asistente de la plantilla escribe el contenido en el mismo JSON en español (mismo traductor, mismos nombres, colores y errores) en vez de `contenido_html`. Incluye sus herramientas, instrucciones y los ejemplos de `server/ai/resources/escenarios.json`. Antes de quitar el HTML, comparar ambos formatos con la IA real (tamaño y aciertos, sobre todo en tablas grandes); esa prueba gasta llamadas a la API. Los JSON antiguos con HTML se siguen importando (S5). Pedido: «porque mejor no hacemos que el agente como tal forme el JSON, en vez de que escriba el html».

Supuestos del agente (decírselo al usuario al entregar):
- Como solo se guarda el color en `#RRGGBB`, los nombres de `colores` y `estilos` se generan al exportar de forma determinista y descriptiva (`azul_claro`, `azul_oscuro`, `encabezado`, `centrado`…). Un nombre propio puesto a mano se acepta al importar, pero no se conserva.
- Un comportamiento nuevo (por ejemplo, otro cálculo) seguirá requiriendo código; ya se le dijo.

## Tasks

- [x] T1 (S1–S5) — traductor entre el árbol interno y el JSON en español, conectado a exportación e importación, con pruebas de ida y vuelta (RED primero). Commit f5062f7.
- [x] T2 (S6, S7) — esquema, plantilla oficial y documentación. Misma unidad que T1. Commit f5062f7.
- [x] T3 (S4, S6) — prueba con la plantilla local sin escribir en la base, verificador independiente (escribe la plantilla guardada al importar) y revisión de la ventana en pantalla. Commit f5062f7.
- T4 (S8) — el asistente escribe en JSON: no se hizo aquí; queda pendiente en `odd/tasks/asistente-plantilla-en-json.md`.

Ruta: inline (tras compactar hay margen).

## Log

- L1 (2026-11-30) — «ok, una cosa, estaba revisando el json que sale en plantilla, pero sale una mounstrosidad, se supone que era más fácil […] porque no puedo entregar eso a TICs si va a ser complicado». Ya resuelto aparte en 51a23b7: celdas vacías (`data-value="[]"`) y barra horizontal de la ventana.
- L2 (2026-11-30) — «lo malo es que se supone que se habia hecho todo en español, además hay cosas en HTML, no podemos hacer algo, como crear un catalogo de tipos de datos, porque entiendo que hay tipos no? hay como tablas, tablas repetibles, texto, condicional, como el de si, no. y como un catalogo de colores para usarlo en todo, y claro, que sea todo en español, según yo estaba así, y pensado a MUUUY a futuro, para crear cualquier configuracion en el documento».
- L3 (2026-11-30) — «a ver. pero más estandar, porque poner "ocupa_columnas" se escucha bobo, pero me gusta la idea». Se generó la muestra; su `diseño` (sin HTML, 3 colores, 3 estilos) convertido de vuelta a HTML dio un documento idéntico (`documentFromHtml(…, true)`, comparación canónica). La parte de datos y reglas de la muestra no se comprobó de vuelta. El conversor era temporal (Python) y se borró.
- L4 (2026-11-30) — Respuesta a la muestra: «ok, me gusta». Luego: «espera haré un compact, escribe la tarea». No se ha tocado código de esta tarea.
- L5 (2026-11-30) — Investigación hecha:
  - Todo lo que hoy se escribe está en `documentHtml.ts` (369 líneas). Bloques: `paragraph` (`textAlign`), `bulletList`/`orderedList`/`listItem`, `table`/`tableRow`/`tableCell`/`tableHeader` (`colspan`, `rowspan`, `colwidth`, `borderStyle`, `backgroundColor`, `textColor`, `textAlign`, `bold`, `italic`), `documentBlock` (`kind`, `props`, `value`), `group`. En línea: `text`, `hardBreak`, `variable` (`id`, `listStyle`), `response` (atributos libres), `slot`. Marcas: `bold`, `italic`, `underline`, `textStyle` (`color`, `fontFamily`). Directivas en bloques, filas y celdas: `repeat`, `when`, `band`.
  - `blockDefinition.ts` (líneas 249-360): `slot` admite `value`, `prop`, `item`, `counter`, `sum`, `count`, `index`, más `option` y `mark` solo con `value`; `repeat` es `{value, as?, at_least?}`; `band` solo en filas y es `#RRGGBB`; `when` usa `defineBlockCondition` (mirar también `count`, `filled`, `sum`). La muestra solo cubrió `value`, `index`, `counter`, `sum` y `repeat.value`.
  - Los `mostrar_si` de secciones, `max_caracteres`, `variables`, `documento` y la forma corta ya están en español (`templateSpanish.ts`, `templateShortForm.ts`). La plantilla usa 9 colores; `documento.colores` ya nombra 6.
  - Exportación: `templateReads.ts` (`templateExport`, `withoutUntouchedTables`) y `templateDraft.ts` (`exportedBlock`, que valida con `importsAlike`). Importación: `templateDraft.ts` (`htmlOrDocument`, `fieldDocument`, `htmlLines`, ~líneas 76-92 y 328-345) y `blockDefinition.ts` (`defineBlockLayout`, línea 360). El esquema está solo en `server/configuration/plantilla.schema.json` y lo sirve `modules/template/template-assets.controller.ts`.
  - La pantalla se abre en Plantilla de sílabo → «Editar» → «Más» → «Editar JSON».
  - Siguiente: T1.
- L6 (2026-11-30) — «una duda, porque mejor no hacemos que el agente como tal forme el JSON, en vez de que escriba el html en […] ??». Se recomendó hacerlo después del traductor. Respuesta: «si, y luego empieza ya como tal con la tarea».
- L7 (2026-11-30) — Decisiones al implementar T1+T2 (inline):
  - En una celda o estilo, `negrita`, `color_texto` (y `cursiva`, `subrayado`, `fuente`) son el formato del texto de la celda, como en la muestra. El formato de la celda entera, que guarda el editor al pintarla, va en `negrita_celda`, `color_texto_celda` y `cursiva_celda`.
  - La suma se escribe con su ruta completa (`semanas.*.acd_h`). Una celda vacía sin estilo es `{"texto": ""}`.
  - La subida recortaba los textos y pasaba `""` a `null` (`http/input.ts`): ahora no recorta dentro de `contenido` y `diseño` del formato nuevo, y `texto` nulo es celda vacía. Las pruebas de ida y vuelta pasan por la subida real.
  - `ver_tabla` del asistente sigue en HTML (`exportedBlock`) hasta T4.
  - La ventana escribe en una línea lo que cabe en 120 caracteres (`readableJson`).
- L8 (2026-11-30) — Evidencia: RED 9 de 11 antes de implementar; API 2769/2769, web 1460 (+4 omitidas), tsc sin errores; lint sin avisos nuevos. El esquema (ajv 8, comprobación puntual) acepta la plantilla oficial nueva, la anterior en HTML, la muestra y un caso con todos los elementos, y rechaza clave, elemento, estilo y tipo inventados. Plantilla local leída en solo lectura: importar el JSON nuevo == importar el HTML, 23/23 campos y la definición idénticos a lo guardado; sin HTML ni `data-`. La tabla `unidades` oficial exportada es igual a la muestra salvo el nombre de dos estilos y la ruta de la suma.
  - Siguiente: verificador independiente y revisión en pantalla (T3).
- L9 (2026-11-30) — Verificador independiente: 3 bloqueantes en la importación (contenido sin `tipo` respondía 500; opciones de tabla aceptadas y perdidas en el contenido de una sección; `false` en una pieza no anulaba el formato de la celda) y A3 (mezclar `blocks` con `diseño` recortaba textos). Corregidos con RED primero; en la nueva comprobación quedó el caso de una celda de tabla interior y se corrigió (RED y GREEN). Pantalla: ventana sin HTML ni barra horizontal, una celda por línea; no se aplicó nada. API 2775/2775, web 1460 (+4 omitidas), tsc 0.
  - Quedan como avisos, sin corregir: la muestra escribe `semanas.acd_h` y se necesita `semanas.*.acd_h`; `es_igual_a: ""` se sube como `null`; algunos mensajes de error añaden una línea genérica `definition: …`; `texto: ""` no valida las demás claves de la pieza; un `diseño` que mezcla líneas HTML y objetos sin `tipo` responde 500 y un predefinido sin campo ni contenido puede dar `TypeError` (las dos ya pasaban en 51a23b7).
- L10 (2026-11-30) — Para T4, medido sin IA sobre el contenido de los 23 campos oficiales (caracteres que viajan como argumento): HTML 5778, JSON 6911 (+20 %); en la tabla más pesada para el formato (`contribucion_perfil`) 583 frente a 864 (+48 %). La comparación con la IA real usa la clave `AI_API_KEY` de `.env.local` y gasta llamadas: requiere autorización explícita antes de hacerla.
  - Siguiente: pedir esa autorización y hacer T4.
- L11 (2026-11-30) — Sobre la autorización para comparar con la IA real: «por ahora no, pero dejalo pedniente para luego en un md». Este documento queda cerrado con T1–T3; S8 pasa a `odd/tasks/asistente-plantilla-en-json.md`.
