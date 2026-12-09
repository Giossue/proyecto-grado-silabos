# Respuestas de la plantilla: pocos tipos, iguales en todas partes y sin JSON

Objetivo: que Administración arme cada respuesta en el editor, sin JSON, con pocos tipos que se ven igual en todo el formulario del docente, y con los ajustes a un lado de la hoja. Rama: main (el usuario hace sus commits). Pruebas: vitest (`apps/api`, `apps/web`, `packages/shared`); e2e de Playwright solo con los servidores detenidos.

## Specs

- S1 — Repaso desde cero. Pedido: «diría que tenemos que repasar desde cero las opciones que hay como tal de respuesta, porque no es posible que haya estos errores, tenemos que ver que tipo de opciones hay, pulir todo». Propuesta (L3) sin objeción (L4): pocos tipos, con el mismo nombre y el mismo control en todas partes (respuesta suelta, dato de tabla o columna): Texto, Elegir una, Elegir varias, Número (las horas son un número con su formato), Tabla repetible y Dato del sistema. «Respuesta del docente», las columnas de la tabla repetible y «Propiedades» usan la misma lista de tipos.
- S2 — Sin JSON. Pedido: «el editor de admin no funciona correctamente, y que incluso vi que tenías que modificar JSON directamente, pero eso tenía que ser el ultimo recurso». Lo que hoy dice «use la pestaña «Código»» se hace en el editor: editar las tablas repetibles que ya existen (Identificación, Bibliografía), las listas (Objetivos específicos y Resultados de aprendizaje, hoy de 0 px de alto en la hoja) y «Mostrar solo si» con un Sí/no de una tabla (los datos de discapacidad).
- S3 — Ajustes a un lado. Pedido: «y veo que las configuraciones sale como a un lado y acá arriba, debería salir como modales o algo [captura: pestaña «Diseño de tabla», «Celda de la fila 6, columna 9» encima de la hoja], está horrible la vista en estos casos». Decisión: «1. A» (panel lateral a la derecha; la hoja sigue a la vista). Propiedades, Diseño de tabla, Datos y contenidos y Código se abren en un panel a la derecha de la hoja; la hoja sigue visible, se puede hacer clic en ella y lo seleccionado no queda tapado. Los cambios grandes (nueva tabla repetible, JSON de toda la plantilla) siguen en ventana.
- S4 — Texto «Con formato». Decisión: «2. A» (un ajuste «Con formato» en cada Texto). Encendido, el docente escribe con la cinta; apagado, en un cuadro simple. «Obligatoria», «Mostrar solo si» o un texto al lado ya no cambian el control a escondidas. Supuesto: dentro de una línea con texto o en una celda de tabla el texto va sin formato y el ajuste lo explica.
- S5 — Campus, Correquisitos y Formación. Pregunta del usuario: «si quisiera que correquisitos no tenga la cinta, qué tendría que hacer en la plantilla?». Decisión: «3. No, para qué?» (siguen como campos aparte, sin migración). Se ven y se editan en el editor sin JSON (ayuda, obligatorio, tipo y «Con formato»). Correquisitos queda sin cinta.
- S6 — JSON por campo. Pedido: «y no podemos poner que en lo que es el JSON sea como separado, en vez de que le salga todo junto?». En «Código», además de «Sección «…»» y «Tabla «…»», se elige «Campo «…»» y se ve solo el JSON de ese campo; con un campo seleccionado, «Código» abre en ese campo.
- S7 — Asterisco solo en lo obligatorio. Pedido anterior: «Sabes que faltaría, el asterisco rojo para obligatorio». El asterisco sale solo en lo que el servidor exige (la regla de `asksForAnswer`); lo opcional, por ejemplo «Tipo de discapacidad», no lo lleva.
- S8 — Elegir una con un solo control: «Lista» (opciones a la vista) o «Desplegable»; si es opcional se puede quitar la elección. Igual en respuestas, datos de tabla y columnas.
- S9 — Filas: una tabla deja agregar filas solo si Administración lo eligió; nada se vuelve repetible solo.
- S10 — Limpieza: se quita lo de Coordinación que ya no llega al docente («El docente puede editar» y opciones por asignatura, «Insertar opción», pantallas sin enlace) y el código muerto; `AGENTS.md` dice lo mismo que `docs/sistema.md` (Coordinación no llena campos).
- S11 — Español sin claves. El editor no muestra claves ni jerga («encabezado_azul_claro_letra_azul_oscuro_negrita_tamaño_10», «disability», «Para negar, use false en la prueba», «identificacion.*»); las reglas de Unidades salen solo en Unidades. Detalles: «Respuesta del docente» con texto; el tipo de respuesta empieza en «Texto libre»; la tabla de identificación con nombre; «Insertar» no se desactiva por errores.
- S12 — Documentación, ayuda de pantalla, guías y manuales al día.

## Tasks

- [x] T1 (S3, S6) — escritor; motivo: paralelismo con T2.
  - **Panel:** Propiedades, Diseño de tabla, Datos y contenidos y Código se abren en `TemplateSettingsPanel`, a la derecha de la hoja, de 512 px; bajo 1024 px ocupa toda la pantalla. Tiene título, «Cerrar» y Escape, y el foco vuelve a la pestaña. Al elegir otro campo, el panel se actualiza.
  - **Código:** «Campo «…»» va primero y está elegido por omisión. «Aplicar» reemplaza solo ese campo y aplica la sección por el mismo camino. Si se llega desde Propiedades o Diseño de tabla, se abre en esa tabla.
  - **Diseño de tabla:** la tabla ancha se desplaza dentro del panel.
  - **Pruebas:** RED 9 → verde. Configuración+plantilla: 222. tsc y eslint limpios. El padre volvió a correr el panel, Código y la cinta: 28.
  - **Docs pendientes (T9):** `sistema.md` §147–150 y `screenTours.ts:53-57`.
- [x] T2 (S10, parte) — escritor; motivo: paralelismo con T1.
  - **Hecho:**
    - `AGENTS.md` dice lo mismo que `docs/sistema.md:157`.
    - Se borraron `BulkFieldDialog`, `SubjectSelectionBar`, `api/ficha-bulk.ts` y `fichaBulkPath`; nada fuera de las pruebas los usaba.
    - `TemplateResponseTool` ya no tiene `fixed`/`templateOptions`/«Restablecer opciones de la plantilla». La pista de opciones dice «Escriba las opciones que podrá elegir el docente».
  - **Verde:**
    - api configuración+sílabo+módulos: 898;
    - web: 858;
    - tsc de api y web limpio;
    - el padre volvió a correr `TemplateResponseTool` y `careerScope`: 20.
- [x] T2b (S10, API y formulario del docente) — escritor.
  - **Se quitó:** el módulo `ficha` y sus 7 rutas (`apiRoutes.json` queda en 227 filas), las escrituras, cargas masivas y la vista previa por materia, `teacher_options` y los candados en la API, en shared y en la IA, y las opciones del formulario del docente. La ayuda del docente nombra «Opciones».
  - **Pruebas:** RED → verde (rutas 404, plantilla vieja con `teacher_options` igual, IA sin opciones, sin «Insertar opción»). api 3075 + 1 (el conteo de `apiContract.test.ts`, que el padre corrigió a 227: 230 verdes), web 646, shared 226. tsc y eslint limpios.
  - **Antes y después:** sin cambios byte a byte (payload del docente, vista previa del admin, `document.xml`).
  - **Se conserva:** `teacherLocked`, que todavía lee contenido guardado.
  - **Base:** `valores_campo.asignatura_id` ya no lo escribe nadie (no se borró).
  - Risk: item 3 (se quitaron rutas públicas sin enlaces).
- [ ] T2c (S10) — lo que quedó bloqueado fuera de las superficies de T2b:
  - la página de la materia (también la de `admin/carreras/.../[subject]`), con rutas, guías, ayuda y e2e;
  - la interfaz de opciones (`FieldResponseEditor`, `SegmentedFieldEditor`, «Insertar opción» en `FreeTextEditor`, `TeacherChoiceEditor`);
  - `spaces`/`OneSpace`;
  - `markTeacherChoice` y lo que exporta shared;
  - `profilesFor` y el ciclo de perfiles de `sync`.
  - Se conserva el «Banco de opciones» de la carrera (por campo y por columna, igual para todas las materias; `opciones_banco_carrera`, rutas `option-bank`) y lo que el docente usa para insertarlas. Antes de borrar cada pieza se comprueba que el banco no la usa (L20).
- [x] T3 (S7) — en línea. El asterisco sale solo en lo que el servidor exige.
  - **Servidor:** `syllabusSectionPayload` manda `required` con la misma regla que usa al enviar: `asksForAnswer`, ahora en `templateRuntime.ts`, o texto propio, o sin `responsesEnabled`.
  - **Web:** el campo y la sección usan `field.required`.
  - **Datos de tabla:** `requiredValuePaths` (`packages/shared/src/lib/blocks/rules.ts`) marca lo que piden las reglas «filled» al enviar; sin esas reglas, el único dato siempre visible. En Identificación es «Estudiantes con discapacidad»; «Tipo de discapacidad» y «Breve descripción» quedan sin asterisco.
  - **Pruebas:** RED api 1 y web 2, luego verde. La prueba anterior «todos son obligatorios» quedó con la regla nueva.
  - **Verde:**
    - api configuración+sílabo+IA+módulos: 1720;
    - web syllabus+docente: 392;
    - shared: 225;
    - tsc de api limpio.
- [x] T4a (S4) — corregida tras L9/L10; escritor; motivo: paralelismo con T1 y respaldo de contexto del padre.
  - **Formato efectivo:** `format` (`con_formato` en el JSON); la regla común es `responseFormat(attrs, alone)` en `responseKinds.ts`.
  - **Lado del docente:** `loneSpace`/`openShape` siguen esa regla. Un espacio opcional con formato marca el documento con `optional: true` (lo leen `optionalText()`, `required` y `draftValidation`).
  - **Editor:** interruptor «Con formato» en `TemplateResponseTool`. Está encendido por omisión. Se apaga y se desactiva, diciendo el motivo, cuando el espacio está junto a texto, en una celda o con «Mostrar solo si».
  - **Pruebas:** RED → verde por cada regla. api configuración+sílabo+IA 1180, web 635+218, shared 227. tsc y eslint limpios.
  - **Comparación antes/después:** plantilla oficial y formas antiguas idénticas byte a byte.
  - Risk: item 3 (helpers compartidos). Verificador independiente en curso. `gentle-ai review assess`: RDD apagado; `unassessable` por archivos sin seguimiento.
- [x] T4b (S5) — escritor; motivo: paralelismo con T4a y respaldo de contexto del padre.
  - **Apartado:** Campus, Correquisitos y Formación salen al final de la sección 1, solo al editar, bajo «Datos de la tabla de identificación». Lleva el aviso «No se imprimen aquí: los escribe el docente y el documento los muestra en la tabla de identificación.»
  - **Código:** se dibujan con el mismo `fieldRow` que los demás campos. Los saltos de página están en `templatePagination.ts`.
  - **Pruebas:** RED 4 → verde (`TemplateCardFields.test.tsx`, 6). Configuración+plantilla+vista: 234. tsc y eslint limpios. El padre volvió a correr las 6.
  - **Navegador:** se selecciona Correquisitos y «Código» muestra solo ese campo.
  - **Falta:** Correquisitos sin cinta, después de T4a.
- [x] T5 (S1, S8) — escritor. Elegir una y la misma lista de tipos en el editor.
  - **Docente:** `ChoiceGroup` con «Lista» (opciones a la vista) o «Desplegable». Si es opcional, «Quitar elección». Es igual en `ResponseAnswer` y `BlockForm`.
  - **Editor:** «Propiedades» ofrece:
    - Texto (+«Varias líneas»);
    - Elegir una (+«Sí / No»);
    - Número (+«Formato» Número/Horas);
    - Grupo;
    - Lista.

    `TemplateTableDesigner` usa los mismos nombres. `FREE_TEXT_LABEL` = «Texto», y la API también (`templateRuntime.ts:51`, mensajes 667/669).
  - **Pruebas:** RED → verde en 7 reglas. La plantilla oficial vuelve idéntica byte a byte. web 647, shared 227, tsc limpio.
  - **Padre:**
    - `scroll-lock-offset` en `TemplateSettingsPanel` (regresión de T1; scroll-lock+panel 9);
    - api configuración+sílabo 924.
- [ ] T6 (S2, S9) — Tablas repetibles y listas editables sin JSON; filas solo si se eligió.
  - [x] T6a — escritor (paralelo con T7). Conservó las 5 reglas:
    1. Solo las tablas con lista de filas salen como «Tabla repetible».
    2. «Ver «Bibliografía»» abre «Propiedades» y dice dónde se cambia el diseño.
    3. Las listas muestran viñetas de ejemplo en la hoja (solo en la hoja; si la hoja se va, sobra).
    4. «Diseño de tabla» de una lista explica cómo se imprime y lleva a «Propiedades».
    5. Un campo sin nombre usa el título de su sección.
    - **Pruebas:** RED → verde. web 517, tsc y eslint limpios. Vista previa de la plantilla oficial idéntica (44 153 bytes). El padre volvió a correr: 34.
    - **Quedan en «Código»:**
      - las celdas que juntan texto y dato (encabezados de Identificación);
      - la repetición por unidades y la condición de Evaluación;
      - las reglas de fila;
      - el estilo numerado de las listas;
      - los mensajes de `repeatableTable.ts`.
    - **Hallazgo:** en la plantilla oficial ninguna tabla cabe en el diseñador de tabla repetible.
    - **Falta, fuera de su alcance:** el texto de ejemplo «Campo sin nombre» en `TemplateFieldControls.tsx`.
    - Risk: item 3 (`DocumentBlockContent`, solo en modo configurar).
- [x] T7 (S2) — escritor (paralelo con T6a).
  - **Hecho:**
    - En «Propiedades», «Mostrar solo si» de un dato tiene tres controles: «Dato» («Siempre», otro dato de la tabla o de un grupo, o un texto fijo de la tabla), «Condición» (es / está vacío / no está vacío / es cero / no es cero) y «Valor» (las opciones, si es una elección).
    - El «Elemento» de una «Lista» se edita como cualquier dato.
    - Una lista con «Elemento» ya no ofrece «Agregar dato», que el esquema rechaza.
  - **Pruebas:** RED → verde en 4 reglas. La ida y vuelta queda idéntica byte a byte, con el orden de claves. web 735 verdes; la única falla era la prueba en curso de T6a. shared 227, tsc de web limpio. El padre volvió a correr las 3 pruebas: 49.
  - **No hecho: condición de un campo con un dato de tabla.** Hoy `field_conditions` es `{response, options}` y no puede señalar un dato de tabla. Haría falta una forma nueva, `{"value":"<campo>/<ruta>","options":[…]}`, que cambia `defineCondition`, `evaluateConditions` (api y web), `invalidCondition`, `templateSpanish.ts` y `usedOptions`. Se decide junto con el constructor tipo formulario.
  - Risk: item 3 (`controlOf`/`shownProperties` también alimentan las variables; se revisó).
- [ ] T8 (S11) — Español sin claves y detalles.
- [ ] T9 (S12) — Docs, ayuda, guías y manuales.

## Log

- L1 (2026-12-09) — Usuario: «te acabas de hacer un lio por lo visto, lo cual me dice que el editor de admin no funciona correctamente, y que incluso vi que tenías que modificar JSON directamente, pero eso tenía que ser el ultimo recurso... y con respecto a qué hacemos... diría que tenemos que repasar desde cero las opciones que hay como tal de respuesta, porque no es posible que haya estos errores, tenemos que ver que tipo de opciones hay, pulir todo».
- L2 (2026-12-09) — Usuario: «y veo que las configuraciones sale como a un lado y acá arriba, debería salir como modales o algo [captura], está horrible la vista en estos casos».
- L3 (2026-12-09) — Repaso de solo lectura (código y editor en el navegador; Engram 2733). Hoy:
  - **Texto:** sale de 5 formas.
  - **Elegir una:** sale de 5 formas.
  - **Filas repetibles:** hay 3 mecanismos.
  - **Tipos en el editor:** hay 3 listas distintas.
  - **Campos de la tarjeta:** Campus, Correquisitos y Formación no se dibujan en la hoja (`CARD_FIELDS` / `drawnInDocument`, `TemplateVisualBuilder.tsx:219`), así que se cambian solo con JSON.
  - **Cinta o cuadro:** lo decide una regla escondida, `openShape`/`loneSpace` (`teacherText.ts`). Un «Texto libre» solo y obligatorio sale con cinta; opcional, con condición o con texto al lado, sale como cuadro.
  - **Asterisco:** sale en todo, también en lo opcional.
  - **Coordinación:** «El docente puede editar» y las opciones por asignatura se guardan pero no llegan al docente (`profileTemplates`).
  - **Paneles:** Propiedades, Diseño de tabla y Datos y contenidos ocupan unos 698 de 937 px encima de la hoja.

  Propuesta: los seis tipos de S1.
- L4 (2026-12-09) — Decisiones: «1. A / 2. A / 3. No, para qué?». Antes, mi cambio de Correquisitos en «Código» (espacio «Texto libre» solo) no le quitó la cinta; la plantilla sigue con ese cambio hasta T4. Los 6 sílabos de prueba guardan «Ninguno».
- L5 (2026-12-09) — Usuario: «y no podemos poner que en lo que es el JSON sea como separado, en vez de que le salga todo junto?» (S6).
- L6 (2026-12-09) — T2 terminó en parte; lo pendiente quedó en T2b. Para `docs/sistema.md` (T9):
  - quitar «Llenar un campo en varias materias» (línea 195);
  - reescribir las líneas 180, 182, 183 y 190 cuando cierre T2b;
  - en la 157, los valores por materia se borraron con la migración `20261202170000_borrar_valores_por_materia`.
- L7 (2026-12-09) — En el navegador de Administración, T4b encontró el proceso «En pausa» (no lo pausó T4b) y aceptó un aviso de salir de la página; si había un borrador abierto ahí, se perdió.
- L8 (2026-12-09) — Correquisitos sin cinta: se hace con el editor en el navegador (Administración, sin JSON) y se revisa en el navegador del docente.
- L9 (2026-12-09) — Prueba en el navegador. Correquisitos quedó sin cinta, sin usar JSON: en el editor se seleccionó el campo, se apagó «Con formato», luego «Guardar cambios» y «Guardar», y se confirmó «Sílabos afectados: 3 sílabos conservan lo escrito»; después «Reanudar», que respondió `plantilla_cambiada` y la página reintentó sola.
  - **Bloqueo (pérdida de datos):** al reanudar, la adaptación de los sílabos en curso reescribió Correquisitos en los 8 sílabos (16:35:13) con la respuesta vacía `{"kind":"texto","value":"","format":false}`. El «Ninguno» escrito como texto con formato no pasó al `value` del cuadro, aunque el diálogo dice «conservan lo escrito». Cambiar el control de un campo ya escrito debe llevar su texto al control nuevo, en los dos sentidos.
  - **Además:**
    - «Guardar cambios» en «Tipo de respuesta» le quitó al espacio su `id` (`correquisitos`): un «Texto libre» sin opciones pierde el `id`, y las condiciones se refieren a los espacios por `id`.
    - El espacio «Texto libre» no sale en el árbol de accesibilidad normal ni se ve cuando está seleccionado.
    - «Reanudar» falla primero y reintenta sin avisar.
  - **Arreglo después:** devolver «Ninguno» a los 8 sílabos de prueba.
- L10 (2026-12-09) — Verificador independiente de T4a: sin bloqueos.
  - **Cumple:** S4 completo; la plantilla oficial queda idéntica byte a byte y las formas antiguas iguales.
  - **Avisos:**
    1. Al apagar el formato, el texto queda oculto (ya pasaba antes con «Obligatoria» apagada).
    2. Del cuadro a la cinta se pierden los saltos de línea.
    3. `con_formato:true` en el JSON se ignora sin aviso cuando no se puede aplicar.
    4. `plantilla.schema.json:526` y `templateKnowledge.json` no tienen `con_formato`.
  - **Decisión:** el aviso 1 se trata como bloqueo por la pérdida real de L9. Corrección única al escritor de T4a: llevar el texto al control nuevo en ambos sentidos (al reanudar, al leer y al enviar), que el ensayo diga la verdad y que «Guardar cambios» conserve el `id`.
- L11 (2026-12-09) — Corrección de T4a.
  - **Al reanudar** (`adaptToTemplate`, y `restartKeepingTeacherText` para los sin iniciar), al leer y al enviar, `writtenValue` lleva el texto al control nuevo. De cinta a cuadro, los párrafos se unen con «\n» en `value`; de cuadro a cinta, cada línea queda como un párrafo.
  - **Sin recorte:** el texto pasa completo; el límite de 3000 caracteres se aplica al guardar y al enviar.
  - **`nodeFor`** conserva el `id`.
  - **Pruebas:** RED → verde. api 1191 + operaciones/académico 385, web 638, shared 227. tsc y eslint limpios. Antes/después: la plantilla oficial queda idéntica.
  - **Recheque del padre:**
    - Volvió a correr las pruebas nuevas: api 100, web 26.
    - Devolvió «Ninguno» (texto con formato, como estaba) a los 8 sílabos de prueba (`valores_campo`, base local).
    - La API ahora entrega `value` «Ninguno» en el cuadro. En Cálculo I, Correquisitos es un cuadro simple sin cinta que muestra «Ninguno».
  - Risk: items 1 y 3.
- L12 (2026-12-09) — T5 cerrada; T6a y T7 en paralelo, con superficies separadas.
  - **T6a:** hoja, diseño de tabla y tabla repetible.
  - **T7:** Propiedades y condiciones.
  - **T2b:** escritor aparte en paralelo. Sin cambios en el esquema ni migraciones. Las plantillas guardadas con claves viejas deben seguir cargando igual.
- L13 (2026-12-09) — Usuario: «pensaba que el constructor sea algo como estos la verdad [captura: OpnForm, HeyForm, Formbricks, LimeSurvey, Nextcloud Forms], en vez que se parezca como una hoja de word, eso si, en la vista previa y como resultado final si será como tal una hoja de word, porque me dijeron que actualmente es complejo como admin modifica la plantilla». Pregunta: ¿cuánto pasa a ser formulario? Respuesta: «Todo en formulario» (todo se arma en tarjetas, también los textos fijos y las tablas; la hoja se genera sola; se pierde control fino del diseño).
  - **Consecuencias:**
    - el trabajo propio de la hoja (T6a reglas 2–4, T8) queda reemplazado;
    - a T6a se le pidió cerrar en verde, conservando las reglas 1 y 5;
    - un explorador mapea el modelo para diseñar el constructor.
- L14 (2026-12-09) — Usuario: «Claro, lo primero sería que veas cada de esos repositorios, incluso el mismo google form puedes revisarlo en chrome para que veas como se crea, porque como digo, tenemos que hacerlo muy fácil y para eso debemos basarnos en lo que existe».
  - Dos investigadores revisan OpnForm/Formbricks/HeyForm y Google Forms/LimeSurvey/Nextcloud Forms.
  - El padre probó OpnForm en el navegador (sin cuenta). Tiene tres columnas:
    - a la izquierda, la lista de bloques con tipo, asterisco y engranaje;
    - al centro, la vista previa en vivo, con el bloque elegido resaltado;
    - a la derecha, el panel del bloque con «Options», «Logic» y «Validation», o «Add Block» con los tipos agrupados («Input Blocks», «Layout Blocks») y un buscador.
  - La lógica de OpnForm es «When [campo] [Equals] [valor]» y luego «Hide Block / Disable Block / Make it optional».
  - Google Forms pide iniciar sesión, así que no se probó en vivo.
- L15 (2026-12-09) — Mapa del modelo para el constructor tipo formulario (explorador, solo lectura).
  - **Un campo es un solo documento Tiptap.** Arriba puede tener `paragraph`, `table`, listas o `documentBlock`. Dentro de un párrafo: texto, `variable` o `response`.
  - **Se guarda todo junto.** Todo pasa por `PUT :id/json` (la plantilla entera). El servidor rehace secciones y campos por clave y compara cada campo (`templateRehearsal.ts:98-134`). Si se reescribe un campo que nadie tocó, los sílabos salen «afectados»: la ida y vuelta tiene que ser idéntica byte a byte.
  - **No caben en tarjetas planas sin perder diseño:** `asignatura` (rejilla de 9 columnas con celdas unidas), `unidades`, `firmas`, `componentes_evaluacion`, `nombre_campus` (respuesta dentro de una frase) y `conducta_etica` (texto con lista).
  - **Formulario del docente:** sigue el orden de secciones y campos; Campus, Correquisitos y Formación se imprimen dentro de la tabla de identificación.
  - **Vista previa:** hoy es `draft/preview` en el servidor, dibujada dentro de `TemplateVisualBuilder`; no hay un componente de hoja aparte.
  - **Pruebas:** cambiar el constructor rompe unas 165 pruebas web y los e2e `template-editing` y `administration`.
  - **Riesgos:** cuidar la identidad del campo, deducir el tipo de tarjeta con las mismas reglas del servidor, que las condiciones apunten a respuestas anteriores (cuidado al reordenar) y que la vista previa sea fiel.
- L16 (2026-12-09) — Investigación de Google Forms, LimeSurvey y Nextcloud Forms (fuentes primarias).
  - **Los tres:** una columna de tarjetas, «+» con selector de tipo (preguntas / diseño) y, en la tarjeta, obligatoria, duplicar, borrar y mover.
  - **Condiciones:**
    - Google y Nextcloud saltan a otra sección según la respuesta (fácil).
    - LimeSurvey usa «Display only if» con códigos y expresiones (difícil). Su diseñador visual sí sirve de modelo: solo preguntas anteriores, opciones de una lista y una insignia en la tarjeta.
  - **Ninguno deja que quien responde agregue filas**, así que la «Tabla repetible» no tiene modelo. Lo más cercano para definir columnas es el editor de filas y columnas de Nextcloud.
  - **Evitar lo que hace difícil a LimeSurvey:**
    - claves en vez de textos;
    - perder las opciones al cambiar el tipo;
    - no tener deshacer;
    - romper condiciones al reordenar sin avisar.
  - Scratch del investigador: `/tmp/formbuilders-PpIo08/` y `/tmp/fb-scripts/` (el padre los borra al cerrar el diseño).
- L17 (2026-12-09) — Investigación de OpnForm, Formbricks y HeyForm (código y documentación).
  - **Ideas para copiar:**
    - de Formbricks, «Show question if…» como insignia en la tarjeta con una ventanita: pregunta → condición → valor, «Listo» desactivado hasta completar, solo preguntas anteriores, y un motivo si no hay ninguna;
    - de OpnForm, el selector de tipos con buscador, dividido en preguntas y diseño; el «*», el ojo y el engranaje en cada fila; deshacer y rehacer; y el aviso «Campo eliminado — Ctrl+Z para deshacer»;
    - de HeyForm, «Input table»: el admin define las columnas y las filas crecen para quien responde (el modelo de la Tabla repetible);
    - la forma de mostrar una elección es un ajuste, no un tipo aparte;
    - editar todas las opciones de una vez, una por línea;
    - la validación escrita como frase;
    - de Formbricks, los errores contados en cada tarjeta antes de guardar.
  - **Guardado:**
    - OpnForm usa un «Guardar» explícito, con estado «Cambios sin guardar / Guardando / Todo guardado».
    - Formbricks y HeyForm guardan el borrador solos y publican con un paso aparte.
  - Scratch: `/tmp/formbuilders-research.mWUDLh/` y `/tmp/formbuilders-scripts/`.
- L18 (2026-12-09) — Usuario, sobre dónde va la hoja Word: «Como en google form capaz» (tarjetas a todo el ancho; la hoja se ve con «Vista previa»). Envió una captura de Google Forms en su Brave: tarjeta con «Pregunta sin título», el tipo «Varias opciones» a la derecha, «Opción 1», «Añadir opción o añadir respuesta "Otro"», y abajo duplicar, borrar, «Obligatorio» y ⋮. La barra flotante de la derecha tiene: agregar pregunta, importar, título y descripción, imagen, video y sección. Arriba: «Preguntas / Respuestas / Configuración», vista previa, deshacer/rehacer y «Publicar».
  - El usuario pidió: «por cierto lo abri en brave, puedes ver la manera de usar mi brave e interactuar».
  - Una captura de pantalla de prueba mostró en Brave una pestaña con datos bancarios. Se borró al instante. No se maneja el Brave personal.
- L19 (2026-12-09) — Parte de T9 hecha desde `constructor-tipo-formulario.md`: el conteo de rutas de `docs/sistema.md` ya refleja T2b (sin la fila `academic` de la ficha, coordinación 46, carreras 32). Falta el resto de T9 y T2c.
- L20 (2026-12-09) — Usuario, sobre T2c: «ah no, las opciones si deja por si acaso» y «o sea opciones generales creo que son no? creo que va por campo». Las opciones que quedan son las del banco de la carrera, por campo; T2c solo quita lo que era por materia.
