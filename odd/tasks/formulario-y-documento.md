# Formulario y Documento separados

La plantilla pasa a dos partes: el formulario (lo que responde el docente, guardado como variables) y el documento (una hoja tipo Word que usa esas variables y las del sistema). La base queda con tres columnas JSON en lugar de cuatro tablas. Rama: main. Pruebas: vitest (api, web, shared).

## Specs

- S1 (2026-12-09) — «Algo que quiero que quede claro son los procesos de Formulario y Documento son diferentes, en formulario básicamente armo lo que responde el docente y que se almacena en variables por así decirlo, y luego en Documento se construye como si fuera un word y ahí voy usando las variables como del sistema como los del formulario».
- S2 (2026-12-09) — «no es que solo debas guardarlo, sino que ahora toca rediseñar todo, porque entiendo que hay una sola tabla para el documento no? o cómo va la cosa? por eso digo toca ver la bd como se hará ahora».
- S3 (2026-12-09) — Modelo de base aprobado («ok, me parece perfecto, hagamoslo»), siguiendo el patrón de OpnForm, Formbricks y HeyForm («es que... tantas tablas? puedes ver en estos repos como lo hacen lo de los formularios en sus bds»):
  - `plantilla_silabo.formulario_plantilla` (JSON): secciones → preguntas. Cada pregunta es una variable: clave, nombre, tipo, obligatoria, ayuda, ajustes del tipo (opciones, columnas de tabla) y si la IA la puede leer.
  - `plantilla_silabo.documento_plantilla` (JSON): un solo documento tipo Word con texto, tablas, saltos de página u orientación, y nodos de variable que apuntan a una pregunta del formulario o a un dato del sistema.
  - `silabos.respuestas_silabo` (JSON): las respuestas del docente, por clave de variable.
  - Se quitan las tablas `secciones_plantilla`, `campos_plantilla`, `definiciones_campo` y `valores_campo`.
- S4 (2026-12-09) — Coordinación: «Solo el docente». El formulario lo responde solo el docente; no hay «¿Quién lo llena?» ni valores por materia.
- S5 (2026-12-09) — Datos actuales: «backup y ahi vemos como migramos». El respaldo de producción ya está hecho (L4). La forma de migrar se decide después.
- S6 — Reglas que se mantienen (de `AGENTS.md`, `docs/sistema.md` y decisiones anteriores):
  - una revisión enviada o aprobada conserva su contenido congelado;
  - toda migración que reescriba la plantilla guarda y restaura `plantilla_modificada_en`;
  - base simple, sin tablas de más;
  - interfaz en español y sin comentarios en el código;
  - el constructor es genérico, sin JSON a mano.

- S7 (supuesto de diseño, derivado de S3) — Forma de los JSON. Las claves van en español, como el JSON de la plantilla:
  - **`formulario_plantilla`:** `{ secciones: [{ clave, titulo, preguntas: [{ clave, nombre, tipo, obligatoria, ayuda?, ia_puede_leer, ajustes? }] }] }`.
    - La `clave` de una pregunta es el nombre de la variable: snake_case y única en todo el formulario.
    - Tipos: `corta`, `parrafo`, `lista`, `opciones`, `casillas`, `desplegable`, `numero`, `escala`, `fecha`, `hora`, `tabla`.
    - `tabla` lleva columnas, y cada columna es una mini pregunta.
    - Las tablas fijas y el texto fijo no son preguntas: van al documento.
  - **`documento_plantilla`:** un documento TipTap con nodos `variable` `{ origen: "formulario" | "sistema", clave }`.
  - **`respuestas_silabo`:** `{ [clave]: valor según el tipo }`.
- S8 (2026-12-09) — Editor del Documento: «ok hazlo». Además del texto con formato e insertar variables del formulario y del sistema, permite:
  - tablas, como la escala de valoración;
  - encabezado con los logos de la universidad y la facultad;
  - saltos de página y tramos en hoja horizontal, como la planificación de unidades;
  - partes que solo salen según una respuesta («Mostrar solo si»).
- S9 (2026-12-09) — El Documento se arma con un editor tipo Word ya hecho: «Oye pero aca'debe de usarse alguna herramienta tipo word, algo ya preconstruido, no esto». Se eligió «SuperDoc (Recomendado)»: un editor de .docx en el navegador, con licencia AGPL aceptada por el usuario.
  - El Documento pasa a ser un archivo .docx con campos `{{clave}}`, que el sistema rellena con las respuestas y convierte a PDF con Gotenberg.
  - Esto reemplaza el JSON de documento de S3 y S7 y el editor de T8a.
- S10 (2026-12-09) — «A ver lo que yo haga en formulario no es que deba salir … asi que borra esto de acá».
  - El Documento empieza en blanco: nada del formulario se pone solo en la hoja; el administrador coloca cada campo con `{{`.
  - No hay panel «Campos en el documento».
- S11 (2026-12-10) — «ok, ahora acá toca seguir creando otro tipo de respuesta, tocaría crear ahora cual?» y «Hagamoslo empieza con elegir una». Los tipos de respuesta del menú vuelven uno por uno, en este orden: Elegir una; Elegir varias; Lista; Número y Fecha; Tabla (sus columnas usan los tipos anteriores). Escala lineal queda fuera, porque el sílabo actual no la usa, y Hora también: «ok hagamoslo, menos el de hora».

## Tasks

Entrega: en `main` (`AGENTS.md`), con un commit por unidad verificada, solo de mis archivos y sin push. Las 4 tablas se quitan al final: primero se agregan las columnas y el código nuevo, y la app sigue funcionando mientras tanto.

- [x] T1 (S3, S7) — `packages/shared`: esquemas y validación de formulario, documento y respuestas, con pruebas. Delegada (respaldo de contexto). Hecha: `schemas/templateForm.ts` y `lib/templateAnswers.ts`, 36 pruebas (de RED a GREEN); shared 289/289, tsc y eslint en verde. Commit: «feat(plantilla): esquemas del formulario, el documento y las respuestas».
- [x] T2 (S3, S6) — Migración aditiva: `formulario_plantilla`, `documento_plantilla` y `respuestas_silabo`, y un disparador que marque `plantilla_modificada_en` cuando cambien el formulario o el documento, pero no el permiso de la IA. En línea. Migración `20261209210000_formulario_y_documento`, aplicada en local. Verificador independiente: pasa, sin bloqueos (L7). Commit: «feat(base): columnas del formulario, el documento y las respuestas».
- [x] T3 (S1, S3) — API de la plantilla: `GET`/`PUT api/v1/admin/template/{template}/form` y `PUT …/document`, que validan con T1, respetan el bloqueo del proceso y responden 422 con los mensajes. Delegada (respaldo de contexto). API: 3087/3087, tsc y eslint en verde. El padre probó el SQL contra la base local con rollback. La importación y exportación JSON y las rutas en `docs/sistema.md` quedan para T10. Commit: «feat(plantilla): API para leer y guardar el formulario y el documento».
- [x] T4 (S3, S4) — API del docente: `GET api/v1/teacher/syllabi/{syllabus}/answers` y `PUT …/answers/{clave}` (`{ version_bloqueo, valor }`), con las mismas reglas de dueño, periodo, plazo, estado y versión que el PATCH. Además, el PATCH de siempre copia cada respuesta a `respuestas_silabo` en la misma transacción. Delegada. API 3132/3132. El verificador independiente pasó sin bloqueos: el PATCH responde igual que en la base, el SQL funciona sobre la copia de producción y se extrajeron los 95 valores reales sin fallos. Copiar de un sílabo anterior y adaptar al reanudar pasan a T9. Commit: «feat(silabo): respuestas del docente por clave de pregunta».
- [ ] T5 (S1, S6) — Instantánea, Word y PDF desde el documento y las respuestas. Las revisiones congeladas siguen con el renderizador antiguo.
- [ ] T6 (S3) — IA (permiso y contexto), verificación de Biblioteca y banco de opciones, todo por clave de pregunta. *Falta una decisión: qué preguntas verifica Biblioteca y cómo se busca en el catálogo.*
- [x] T7 (S1) — Constructor: la pestaña «Formulario» guarda `formulario_plantilla`. En línea, porque la app está en uso. «Guardar» escribe primero el formulario (`PUT …/form`, con la conversión `templateFormJson.ts`) y después la plantilla de siempre (`/json`), así que las dos fuentes quedan iguales hasta T10. Si el formulario no es válido, no se guarda nada y se muestra el motivo. El permiso de la IA se toma de cada clave del formulario o, la primera vez, de `ai-permissions`. Las tablas y listas diseñadas todavía no pasan al formulario. Web sin fallas nuevas (88 que ya había); tsc y eslint en verde. Commit: «feat(plantilla): el constructor guarda también el formulario nuevo».
- [x] T8a (S1, S8) — Constructor: la pestaña «Documento» pasa a ser un editor tipo Word, con texto con formato, tablas y variables. Se insertan con «/» o con «Insertar respuesta o dato», separadas en «Respuestas del formulario» y «Datos del sistema».
  - El documento entra en el borrador: «Guardar» (después del formulario y antes de `/json`), «Deshacer» y el aviso de cambios.
  - Si `documento_plantilla` está vacío, la hoja inicial se arma desde la plantilla actual: títulos, nombres, la variable de cada pregunta y el texto fijo.
  - En el editor, una variable se lleva como `origen:clave` y se guarda como `{ origen, clave }`.
  - Se agregó el paso «Formulario y Documento» a la guía.
  - En línea. Sin fallas nuevas en la web (88 que ya había); tsc y eslint en verde.
  - Commit: «feat(plantilla): editor del documento con variables del formulario y del sistema».
- [x] T8 (S8, S9) — El Documento con SuperDoc: un .docx en el navegador, con campos `{{` (controles de contenido de Word cuya etiqueta es `{"clave":"formulario:…|sistema:…"}`).
  - Web (en línea): textos de la barra y etiquetas de accesibilidad en español; menú y lista de campos propios en español; la hoja inicial se arma desde la plantilla actual; la pestaña queda montada una vez abierta; «Guardar» exporta y sube el .docx después del formulario y antes de `/json`; telemetría apagada.
  - API (delegada): migración `20261209230000_documento_word` (`documento_archivo_id` reemplaza `documento_plantilla`; la guarda de `archivos` deja borrar la categoría `documento_plantilla`); `GET`/`PUT …/document` con .docx; `templateDocx.ts` lee y valida los campos.
  - Aplicada en local. Prueba de punta a punta en el navegador: guardar, recargar y ver los mismos campos.
  - Web sin fallas nuevas; API 3140/3140.
  - El verificador independiente pasó la migración, el contrato, `templateDocx`, la privacidad y las pruebas, y encontró 1 bloqueo: SuperDoc se reconstruía en cada dibujado. Se corrigió y se volvió a comprobar (L16).
  - Commit: «feat(plantilla): documento de Word con SuperDoc y campos del formulario y del sistema».
- [ ] T8b (S8) — Documento: encabezado con los logos, saltos de página y tramos horizontales (SuperDoc ya los trae; falta probarlos), y «Mostrar solo si».
- [ ] T8c (S11) — Tipos de respuesta del Formulario, uno por uno. En línea.
  - [x] Elegir una. Commit: «feat(plantilla): tipo de respuesta «Elegir una»».
  - [x] Elegir varias. Commit: «feat(plantilla): tipo de respuesta «Elegir varias»».
  - [x] Lista, con el nombre «Varias respuestas». Commit: «feat(plantilla): tipo de respuesta «Varias respuestas»».
  - [x] Número y Fecha, sin Hora. Commit: «feat(plantilla): tipos de respuesta «Número» y «Fecha»».
  - [ ] Tabla.
- [ ] T9 (S1, S4) — Formulario del docente armado desde `formulario_plantilla` y `respuestas_silabo`.
- [ ] T10 (S3, S4) — Limpieza:
  - una migración quita las 4 tablas;
  - se van las pantallas muertas del proyecto de carrera por materia y el código viejo (entre él, `TemplateFieldContent.tsx`, que ya solo usan sus pruebas);
  - se actualiza `docs/sistema.md`.
- [ ] T11 (S5) — Producción: decidir con el usuario cómo migrar, ensayar con el respaldo y aplicar con su confirmación.

## Log

- L1 (2026-12-09) — Pedido original: S1 y S2, textuales.
- L2 (2026-12-09) — Se revisaron los esquemas de OpnForm, HeyForm, Formbricks, LimeSurvey y Nextcloud Forms. Los tres primeros guardan el formulario como JSON dentro de una fila y cada envío como un JSON. El usuario aprobó el modelo de tres columnas JSON (S3).
- L3 (2026-12-09) — Decisiones del usuario: «Solo el docente» (S4) y «backup y ahi vemos como migramos» (S5).
- L4 (2026-12-09) — Respaldo de producción con la conexión de `~/.pgpass`, confirmada por el usuario:
  - archivo `~/respaldos/silabos/produccion-20261209-2008-antes-formulario-y-documento.dump` (340 KB, 38 tablas);
  - producción tiene 5 sílabos (3 en borrador, 1 en revisión, 1 sin iniciar), 95 `valores_campo`, 1 revisión, 22 secciones y 42 campos.
- L5 (2026-12-09) — Mapeo de lo que usa las cuatro tablas:
  - Todo pasa por `loadTemplate` (`apps/api/src/server/shared/templateStore.ts:24`).
  - Guardar en el constructor (PUT `/json`, `templateProvisioner.ts:202-236`) recrea los UUID de todos los campos. Hay que cambiar todo lo que use esos UUID: el PATCH del docente, el permiso de la IA, `campos_enviados` y `definition_id` en la instantánea.
  - `plantilla_modificada_en` dispara el rehacer al reanudar (`reopenCatchUp.ts:61-105`).
  - Las revisiones guardan su instantánea completa en `contenido_enviado`, protegida para que solo se agregue, así que siguen viéndose con el renderizador antiguo.
  - Biblioteca depende de los bloques `libros` y de `library_sections`.
  - La pantalla `CoordinationSubjectProfilePage` llama a una ruta que ya no existe.
  - Tamaño: unos 74 archivos de la API, unas 68 de 164 rutas y unos 90 archivos de la web.
  - Antes del cambio ya fallan 88 pruebas en configuración, sílabo y plantilla, por el rediseño del constructor. Se comparan listas de fallas en lugar de esperar todo en verde.
- L6 (2026-12-09) — T1 hecha por un escritor delegado y comprobada otra vez por el padre (36/36). Supuestos del escritor:
  - los errores de estructura llevan un mensaje genérico; los de quien arma la plantilla nombran la pregunta;
  - `null` cuenta como respuesta vacía;
  - el mínimo y el máximo de `lista` y de las filas de `tabla` solo se revisan con el sílabo completo;
  - en las filas se conservan las columnas que ya no existen.
  
  La revisión con recibos está apagada (global off). La evaluación quedó «unassessable» por archivos sin seguimiento y solo informa. Siguiente: T2.
- L7 (2026-12-09) — T2. Ensayo sobre una copia restaurada del respaldo de producción:
  - `plantilla_modificada_en` no cambia;
  - los 5 sílabos quedan con `{}`;
  - el disparador marca cambios de preguntas y del documento, pero no marca `ia_puede_leer` ni un guardado sin cambios;
  - los CHECK rechazan formas inválidas. El primer intento aceptaba `{}` porque una comparación con NULL pasa la restricción; se corrigió con `IS NOT DISTINCT FROM`.
  
  El verificador independiente confirmó S3 y S6 con 23 casos del disparador, 26 rechazos, concurrencia y md5 iguales antes y después, sin bloqueos. Aviso: el disparador corre antes que los CHECK, así que JSON raros fallan con 22023 en lugar de 23514. La API valida con zod antes de guardar.
- L8 (2026-12-09) — T3. El cuerpo se lee en crudo (`@WebRequest`), porque la entrada PHP recorta textos y cambiaría el documento. El bloqueo es el mismo de `/json` (la pausa no bloquea). Guardar el formulario todavía no revisa que el documento siga usando preguntas que existan: queda para T7 y T8.
- L9 (2026-12-09) — Decisiones del usuario para T7: «Convertir lo actual» (las secciones y preguntas actuales pasan una sola vez al formulario nuevo; el texto fijo y las tablas fijas quedan para el Documento) y «Juntos (Recomendado)» (el constructor y «Ver como docente» cambian a la vez). La interfaz la cambio en línea, porque la app está en uso.
- L10 (2026-12-09) — T7: con «Convertir lo actual» (L9), el primer «Guardar» pasa las preguntas actuales a `formulario_plantilla`. «Ver como docente» en edición ya se arma desde el borrador (`draft/preview`), igual que el formulario guardado, así que no hizo falta cambiarlo ahora. Queda pendiente: el interruptor instantáneo «La IA puede leerlo» no actualiza el formulario hasta el siguiente «Guardar» (T6). Antes de T7 se hizo un commit aparte con los arreglos pequeños del día (4ec9872).
- L11 (2026-12-09) — T4. Decisiones del padre:
  - el PUT pide y devuelve `version_bloqueo`, porque sube `version_borrador` y si no el cliente chocaría con 409;
  - copiar y adaptar al reanudar pasan a T9, junto con el formulario del docente: hoy `draftStartStore.ts` e `inProgressWork.ts` escriben solo `valores_campo`.
  
  Avisos del verificador para T9:
  - la copia desde el PATCH borra una respuesta que no se puede convertir (tablas y listas todavía no se convierten);
  - `casillas` descarta opciones desconocidas.
  
  Se borraron los archivos temporales con datos de producción.
- L12 (2026-12-09) — El usuario aprobó el editor del Documento (S8: «1. ok hazlo»). Sobre Biblioteca respondió «No entiendo aún»; se le explicará otra vez con palabras más simples. T6 sigue pendiente de esa decisión.
- L13 (2026-12-09) — T8a. `FreeTextEditor` recibió dos props opcionales, `variablesLabel` y `variableGroups`; sin ellas se comporta igual que antes (formulario del docente). En el formulario de la plantilla, `DraftState.document` es opcional. Tras guardar, la caché del documento se actualiza con lo que devuelve la API (`onDocumentSaved`), para no mostrar un instante el documento anterior.
- L14 (2026-12-09) — El usuario rechazó el editor de T8a («debe de usarse alguna herramienta tipo word, algo ya preconstruido»). Se compararon SuperDoc, ONLYOFFICE y Tiptap Pages; eligió SuperDoc (S9). Siguiente: probar SuperDoc en la app (React 19, Next 16), decidir cómo se guarda el .docx (archivo en MinIO con referencia en `plantilla_silabo`, con una migración nueva solo en local) y reemplazar T8a.
- L15 (2026-12-09) — «si arregla todo». Se instaló SuperDoc 1.47.6 (la 2.x choca con el componente de React), con `vue-demi: false` en `pnpm-workspace.yaml`. Problemas encontrados y arreglados:
  - la referencia al editor no pasaba por `next/dynamic` y se cambió a una prop `handleRef`;
  - el observador de etiquetas entraba en un bucle («Zoom»→«Zoom») y ahora solo escribe si el texto cambia;
  - abrir un documento guardado marcaba cambios y ahora solo cuentan los cambios posteriores;
  - el 401 de la consola es `/api/v1/session` en la pantalla de ingreso.
  
  Riesgo: ítems 1, 2 y 3. Verificación independiente lanzada antes del commit.
- L16 (2026-12-09) — Bloqueo del verificador: `onReady` y `onFieldsChange` eran funciones nuevas en cada dibujado, y el template-builder reconstruye SuperDoc cuando cambian, así que se perdía lo editado.
  - Arreglo: `useCallback` fijos, y un export vacío muestra «No se pudo leer el documento de Word. Abra «Documento» y vuelva a guardar» sin guardar `/json`.
  - Pruebas que lo fijan: `TemplateWordEditor.test.tsx` (mismas funciones en cada dibujado) y `useTemplateDraft.test.tsx` (export vacío). RED y luego GREEN.
  - Nueva comprobación en el navegador: escribir, cambiar de pestaña, guardar (form→document→json, todo 200) y recargar; el texto sigue. Después se borró la línea de prueba y se guardó.
  - Avisos aplicados: el editor fuera de pantalla queda `inert` y se quitó `@superdoc-dev/react`, que no se usaba.
  - Avisos pendientes:
    - `templateDocx` no limita el tamaño descomprimido (ruta solo de Admin);
    - no lee campos en notas al pie ni en comentarios.
- L17 (2026-12-09) — S10 aplicado:
  - se quitaron la hoja inicial armada desde las secciones (`initialDocumentHtml`) y el panel de campos (sin la prop `list`, el template-builder no lo dibuja);
  - en el editor se borró el contenido que ya estaba guardado (seleccionar todo, borrar y guardar) y se comprobó que recarga en blanco;
  - la hoja queda centrada (`.superdoc` con `justify-content: center`).
  
  Web sin fallas nuevas; tsc y eslint en verde.
- L18 (2026-12-09) — «ok pero no se ve como si fuera una hoja 4 A».
  - Se parte de un .docx en blanco A4 (`apps/web/public/plantilla/documento-a4.docx`: 21 × 29,7 cm, márgenes de 2,5 cm, Arial 11).
  - Las páginas se ven como hojas: fondo gris, borde (con `!`, porque la capa CSS de SuperDoc se impone a la nuestra), separación y desplazamiento propio bajo la barra fija.
  - El documento guardado (vacío, tamaño Carta) se reemplazó por el A4 con `PUT …/document` desde el navegador de Admin; al recargar mide 794 × 1123 px.
  - Web sin fallas nuevas.
- L19 (2026-12-09) — «Quitemos eso que lo contiene a la hoja y la cienta de opciones, sino que dejemoslo como tal que use la pantalla y quitemos ese titulo de arriba, porque ya no es necesario» y luego «pero veo que tiene doble scrollbar».
  - Sin caja con borde: el Documento usa todo el ancho (`max-w-none`) y la cinta es una franja `bg-card` con borde arriba y abajo.
  - Sin el campo del título en el constructor; al guardar se manda el título guardado.
  - Una sola barra de desplazamiento: el editor ya no tiene alto propio (`h-auto!`, `overflow-visible!`) y la cinta es `sticky` bajo la barra del editor (45 px). Medido en el navegador de Admin: un solo elemento con desplazamiento y la cinta queda arriba al bajar.
  - Web sin fallas nuevas; tsc y eslint limpios.
- L20 (2026-12-09) — «Pon esto aca' [las pestañas, en la barra de arriba] y borra "Arme el documento como en Word. Para poner una respuesta del formulario o un dato del sistema, escriba «{{» y elija el campo."»
  - Las pestañas «Formulario» y «Documento» van en el centro de la barra (rejilla de tres columnas desde `lg`), del mismo alto que los botones, así la barra sigue en 45 px y la cinta fija no se mueve. Se ocultan en la vista previa, como antes.
  - Se quitó el texto de ayuda; la guía «Formulario y Documento» ahora dice que «{{» coloca las respuestas.
  - Prueba de la barra actualizada; web sin fallas nuevas; tsc y eslint limpios.
- L21 (2026-12-09) — «pongamos mejor esto acá» (flechas: «Volver» y «Ajustes…Guardar» bajan a la fila de la cinta de Word). Ante la duda sobre las pestañas, el usuario eligió «Debajo de la cinta».
  - La cinta de SuperDoc se dibuja en la barra del editor (`toolbar.selector` = `#plantilla-cinta-word`), entre «Rehacer» y «Ajustes», sin fondo propio; la barra mide 45 px en las dos pestañas. Fuera de «Documento» (o en la vista previa) el espacio queda oculto, sin desmontarse, para que la cinta no se pierda.
  - Las pestañas vuelven debajo de la barra, centradas, en las dos vistas.
  - Probado en una pestaña aparte del Chrome de Admin: la cinta responde, lo que no cabe queda en «⋮» y su menú se abre. Web sin fallas nuevas; tsc y eslint limpios.
- L22 (2026-12-09) — «Pero es como si se superpusiera encima, porque se nota como una franja de otro color».
  - La barra pasa de `bg-card` a `bg-background`, el mismo color de la pantalla; queda solo la línea de abajo. Sigue tapando lo que pasa por debajo al desplazarse.
  - Web sin fallas nuevas; eslint limpio.
- L23 (2026-12-09) — «Borremos estas opciones» (estilo de texto, regla, copiar formato y borrar formato del menú «⋮»), «O sea aun los veo acá» y «quitemos lo de color resaltado».
  - SuperDoc no aplica `excludeItems` a los botones del menú «⋮»; se usa `toolbar.groups` como lista de botones permitidos (`WORD_TOOLBAR_ITEMS`), que sí filtra los dos lados. Sin botones de más, el «⋮» desaparece solo; en pantallas angostas vuelve con lo que no quepa.
  - El separador final, que quedaba suelto antes del «⋮» vacío, se oculta con CSS.
  - Las etiquetas de la cinta se traducían solo dentro del editor; ahora también en la barra (y se agregaron las de las opciones de las listas).
  - Probado en una pestaña aparte; web sin fallas nuevas; tsc y eslint limpios.
- L24 (2026-12-09) — «Borremos lo de Datos y mejoremos como se ve lo de diseño [...] veamos que quitar lo de acá». Ante qué dejar, el usuario eligió «Logo y texto vacío (Recomendado)».
  - «Ajustes» es una sola ventana, sin pestañas: «Logo» y «Respuesta en blanco» (`documento.texto_vacio`, «Lo que sale en el documento cuando el docente no responde»). Se quitaron Página, Fuente, Párrafo, Colores y Títulos, que ya da el documento de Word; los valores guardados no cambian.
  - Se borró «Datos» con su código: `TemplateVariablesEditor`, `TemplatePresetsEditor`, `TemplateDesignTools`, el panel y el botón de `TemplateFormData` (quedan `formVariables` y `formPresets`), y sus pruebas.
  - Probado en una pestaña aparte; web sin fallas nuevas (dos que fallaban por «Datos» ya no existen); tsc y eslint limpios.
- L25 (2026-12-09) — «y esto qué es? [Respuesta en blanco] Quitemosle nomás».
  - «Ajustes» queda solo con el logo; la ventana dice «El logo se guarda al elegirlo, sin pasar por «Guardar»». `documento.texto_vacio` conserva su valor.
  - Web sin fallas nuevas; tsc y eslint limpios.
- L26 (2026-12-09) — «lo del logo toca quitar creo, porque entiendo que toca poner como configurar incluso donde saldrá el logo de la U y de cada facultad».
  - Se quitó el botón «Ajustes» con su ventana (`TemplateFormDocumentSettings`, `TemplateFormDesign`), su paso de la guía y `uploadTemplateLogo` del cliente. La ruta `POST /admin/template/{id}/logo` queda en la API sin uso: borrarla en T10.
  - Dónde salen los logos de la U y de cada facultad pasa a T8b (en el documento de Word).
  - La prueba de capas fijas (`scroll-lock.test.tsx`) fallaba desde T8 por dos capas `fixed` nuevas (el editor oculto y el menú de campos); llevan `scroll-lock-offset`. Queda fallando `ModalDescription.test.tsx` por `TemplateFormSettings.tsx`, que viene de antes de esta tarea.
  - Web completo: sin fallas nuevas frente a la base; tsc y eslint limpios.
- L27 (2026-12-09) — Logos en el documento. «U como imagen, facultad como campo (Recomendado)», luego «No la quiero como variable, se ve feo, otra cosa pongamos», luego «la 1 pero es que solo aparece en la primera creo» (imagen de muestra) y «ah no, cada pantalla».
  - Decisión: el logo de la U es una imagen común; el de la facultad es una imagen de muestra que pone un botón «Logo de la facultad» de la cinta, marcada en la imagen (`title` → `wp:docPr descr` = `logo_facultad`), que T5 cambia por el logo de la facultad de cada sílabo con el mismo tamaño y lugar. Los dos van en el encabezado de Word para que salgan en cada hoja.
  - Se descartó el campo `sistema:logo_facultad` (se deshizo sin commit).
  - Pendiente: saber cómo se edita y se crea el encabezado en SuperDoc (la hoja A4 en blanco no trae encabezado; un doble clic simulado no abrió nada). Investigación en curso.
- L28 (2026-12-09) — «Mira lo que sale» (aviso «Double-click to edit header»).
  - SuperDoc ya deja editar el encabezado con doble clic aunque el .docx no traiga uno; probado en una pestaña aparte: entra al encabezado.
  - Sus avisos están fijos en inglés en el código de SuperDoc; se traducen como las etiquetas de la cinta: «Doble clic para editar el encabezado / el pie de página» y «Editando el encabezado · Esc para volver».
- L29 (2026-12-09) — «Y como pongo los logos?» y «Mira sale en inglés» (menú del clic derecho).
  - Botón «Logo de la facultad» al final de la cinta (`customButtons`, listado en `toolbar.groups`): pone donde está el cursor, también en el encabezado, la imagen de muestra `/plantilla/logo-facultad.png` con `alt` «Logo de la facultad» y `title` `logo_facultad` (160 × 48 px). Toma el editor activo con `presentationEditor.getActiveEditor()`.
  - Probado en una pestaña aparte: doble clic arriba crea el encabezado, el botón pone la imagen y el Word exportado trae `word/header1.xml` con `<wp:docPr name="Logo de la facultad" descr="logo_facultad">`, la imagen en `word/media` y el `headerReference` en el documento. No se guardó nada.
  - Traducción: el menú del clic derecho, el cuadro de vínculo, los menús que SuperDoc abre en `body` y los marcadores de posición pasan al español con `translateWordTree`, que salta `.ProseMirror` y `.superdoc-page` para no tocar el texto de la hoja.
  - Para T5: cambiar cada imagen con `descr="logo_facultad"` (cuerpo, encabezados y pies) por el logo de la facultad del sílabo, con el mismo tamaño.
  - Web completo sin fallas nuevas (sigue `ModalDescription.test.tsx`, de antes); tsc y eslint limpios.
- L30 (2026-12-10) — «Porque en vista previa me sale esto?» y «Es que debería salir tal cual lo que pongo en el Documento pues, lo que es Ver como docente en para formulario».
  - «Vista previa» muestra el mismo editor de Word en modo lectura (SuperDoc `setDocumentMode`, sin recrearlo): sin cinta, sin pestañas ni tarjetas, con los cambios sin guardar. Ya no llama a `draft/preview` (la ruta queda en la API; borrarla en T10).
  - Arreglo de paso: «Vista previa» y «Ver como docente» desmontaban el editor de Word y se perdía lo escrito sin guardar en «Documento». Ahora el editor queda montado (fuera de la vista) mientras tanto.
  - Probado en una pestaña aparte, sin guardar: texto escrito → «Vista previa» (solo lectura, con el texto) → «Volver a editar» (editable, el texto sigue) → «Ver como docente» → volver (el texto sigue).
  - Web completo sin fallas nuevas (sigue `ModalDescription.test.tsx`, de antes); tsc y eslint limpios.
- L31 (2026-12-10) — «si pero no deben aparecer los dos acá» (en «Formulario»).
  - «Ver como docente» sale solo en «Formulario» y «Vista previa» solo en «Documento». La guía ya no tiene paso propio de «Vista previa»: el paso «Formulario y Documento» dice que en «Documento» se revisa con «Vista previa».
  - Probado en una pestaña aparte; web completo sin fallas nuevas; tsc y eslint limpios.
- L32 (2026-12-10) — «Lo de deshacer y reahcer solo para el documento nomás».
  - La barra ya no tiene los botones «Deshacer» y «Rehacer» del formulario. En «Documento» la cinta muestra los de SuperDoc (grupo `left: ["undo", "redo"]` en `toolbar.groups`), que deshacen el documento, también el encabezado, y se activan solos.
  - Ctrl+Z / Ctrl+Y siguen deshaciendo las tarjetas solo en «Formulario»; en «Documento», fuera del editor, ya no tocan el formulario.
  - Las pruebas que pulsaban el botón usan `undoShortcut` y `nothingToUndo` (`templateBuilderTesting.tsx`).
  - Probado en una pestaña aparte; web completo sin fallas nuevas; tsc y eslint limpios.
- L33 (2026-12-10) — «al momento de contraer como que no se nota la animación» y «Porque por unos ms se ve así y solo se pone arriba de una, o sea es tosco» (al plegar una sección).
  - Causa: el alto sí se animaba, pero `min-height: auto` no dejaba encoger el bloque; el contenido se borraba, quedaba el hueco y al final saltaba la sección de abajo. Además, el servidor de desarrollo servía una hoja vieja de `globals.css` (la que tenía la animación de alto).
  - Ahora secciones y preguntas se pliegan y despliegan deslizándose 300 ms (`TemplateFormFold.tsx`, `data-fold`, reglas en `globals.css` con `min-height: 0`); lo de abajo sube pegado al borde. Lo que ya estaba abierto al entrar no se desliza. El botón «Agregar» se queda dentro de la sección hasta que termina de cerrarse. Sin animación con «reducir movimiento».
  - Medido en un navegador aparte: 17 ms por cuadro con 3 y con 23 tarjetas. Prueba RED → GREEN en `TemplateFormSections.test.tsx`; web completo sin fallas nuevas (87 de antes); tsc limpio y eslint sin errores.
- L34 (2026-12-10) — «Debe llamarse Deplegar y Contraer». La flecha de secciones y preguntas dice «Desplegar» y «Contraer» (antes «Plegar»); también el paso de la guía y `docs/sistema.md`.
- L35 (2026-12-10) — «Hagamoslo empieza con elegir una» (T8c, S11).
  - El menú de tipos ofrece «Elegir una». Lo demás ya existía: la tarjeta con sus opciones, el guardado en `formulario_plantilla` (`opciones` o `desplegable`), la validación y la vista del docente.
  - Pulido: al elegirla, el cursor queda en la primera opción con el texto marcado; una opción repetida se avisa (antes se descartaba sin decir nada); pasar a otro tipo sin haber escrito opciones ya no pregunta; el aviso dice «Ctrl+Z» (ya no hay botón «Deshacer» en el Formulario).
  - Recorrido en un navegador aparte, con los guardados interceptados: opciones, «Ver como docente» (botones y lista), campo en el Documento y el JSON que se envía.
  - Hallazgo: en «Documento», con la lista de `{{` abierta, Enter no elige el campo: baja de línea y la lista salta a la esquina. Con clic sí funciona. Arreglado en L36.
  - Prueba nueva `TemplateFormChoice.test.tsx`.
- L36 (2026-12-10) — «ok ahora qué? dijiste que habia un error?» (la lista de `{{` en «Documento»).
  - Causa: el cursor sigue en la hoja, así que la lista nunca recibía las teclas. Ahora las escucha mientras está abierta (`TemplateWordFields.tsx`): flechas para recorrer, Enter o Tab para colocar el campo marcado, Esc para cerrar.
  - La lista se cierra antes de que el cursor se mueva (clic fuera, flechas a los lados, Inicio, Fin, Re Pág, Av Pág): antes, elegir un campo después de mover el cursor borraba todo lo que había desde el `{{`.
  - Pruebas RED → GREEN en `TemplateWordFields.test.tsx`; probado en un navegador aparte sin guardar; web sin fallas nuevas; tsc y eslint limpios.
- L37 (2026-12-10) — «ok, vamos a ellos» (T8c, «Elegir varias»).
  - El menú ofrece «Elegir varias», con la misma tarjeta de opciones; pasar de «Elegir una» a «Elegir varias» y al revés conserva las opciones. Se guarda como `casillas`.
  - El docente ve todas las opciones como casillas, una debajo de otra (`ResponseAnswer.tsx`). Antes estaban detrás de un botón. Lo marcado se guarda en el orden de las opciones, y al llegar al máximo permitido las demás se desactivan.
  - Web sin fallas nuevas (87 de antes); tsc y eslint limpios; recorrido en un navegador aparte con los guardados interceptados.
- L38 (2026-12-10) — «Quita lo de pegar varias en elegir varias y una». Se quitó el botón «Pegar varias» y su cuadro. Pegar varias líneas dentro de una opción sigue creando una opción por línea.
- L39 (2026-12-10) — «Acá debe verse como desplegable en la de elegir una» (vista del docente).
  - «Elegir una» siempre se responde con una lista desplegable (`ResponseAnswer.tsx`), también las que se guardaron como «lista». Por eso se quitó «Mostrar como lista desplegable» de «Ajustes», y el menú crea el tipo `desplegable`. Para T9: `opciones` y `desplegable` se dibujan igual.
  - Web sin fallas nuevas (87 de antes); tsc y eslint limpios; visto en un navegador aparte sin guardar.
- L40 (2026-12-10) — «y que es lista?» y, tras explicarla y proponer llamarla «Varias respuestas», «ok hazlo» (T8c).
  - Es un tipo de respuesta más (`lista` en `packages/shared/src/lib/responseKinds.ts` y en `templateRuntime.ts` de la API): un arreglo de textos, sin opciones. Se guarda en `formulario_plantilla` como `lista`, con `ajustes.minimo` y `ajustes.maximo` si se fijan.
  - Constructor: «Varias respuestas» está en el menú con los textos. El mínimo y el máximo van en «Más ajustes…», en «Cuántas respuestas», por L33 del constructor («A la vista solo lo básico»).
  - Docente (`ResponseEntries.tsx`): un recuadro numerado por respuesta; Enter o «Agregar» ponen el siguiente, y pegar varias líneas crea una por línea. El máximo se respeta al escribir y al guardar; el mínimo solo se exige al enviar, para que pueda guardar a medias.
  - También: la notación JSON (`min_respuestas`, `max_respuestas`), lo que lee la IA y la copia a `respuestas_silabo`.
  - Las listas viejas con diseño de tabla (`tabla-lista`) siguen igual.
  - Pruebas RED → GREEN; shared 293/293, API 3148/3148, web sin fallas nuevas (87 de antes); tsc y eslint limpios.
  - Riesgo: item 3 (toca `responseMany`, `responseLines`, `responseAttrs` y la revisión al enviar, que usan todos los tipos). Verificador independiente.
- L41 (2026-12-10) — «y algo pasa acá como que en los tiptap sale como un espacio abajo … si le doy click de nuevo abajo sale otra vez para escribri ahi» (renglón vacío debajo de una lista).
  - Causa: el editor (TipTap, `trailingNode` de StarterKit) mantiene siempre un párrafo vacío al final. Ya no lo agrega después de una lista (`FreeTextEditor.tsx`); después de una tabla se mantiene, para poder seguir escribiendo. Para salir de la lista: Enter dos veces.
  - Prueba RED → GREEN en `FreeTextEditor.test.tsx`; web sin fallas nuevas; comprobado en un navegador aparte.
- L42 (2026-12-10) — Verificación independiente de L40 (commit `46f6249`).
  - Los siete tipos anteriores responden igual que antes: unas 305.000 salidas comparadas con la versión previa, sin diferencias.
  - Un bloqueo: con un máximo, pegar varias líneas en medio de «Varias respuestas» cortaba la lista por el final y borraba respuestas ya escritas. Corregido en `ResponseEntries.tsx`: solo entra lo que cabe y se avisa («No cupo todo: se admiten 3 respuestas»). RED → GREEN, y las comprobaciones del verificador pasan con el arreglo.
  - Avisos sin corregir: los mensajes para datos mal formados de `lista` se leen raro (solo llegan por JSON o API), y la herramienta vieja de «Texto con respuestas» no muestra el mínimo ni el máximo.
- L43 (2026-12-10) — «Veo que no me permite escribir para ver como se vería … como admin digo … en los tiptap me refiero» («Ver como docente»).
  - Causa: SuperDoc, una vez abierto «Documento», escucha el teclado de toda la ventana y se queda con lo que se escribe en cualquier otro editor `.ProseMirror`. Desde que el Word queda montado fuera de la vista (L30 y siguientes), el texto del docente iba a parar a la hoja.
  - `FreeTextEditor.tsx` lleva ahora `data-editor-ui-surface`, la marca con la que SuperDoc reconoce un área que no es suya. Cubre todos los editores TipTap de la app, también los de ventanas.
  - Reproducido y comprobado en un navegador aparte: antes el texto salía en la hoja; ahora sale en la pregunta y la hoja no cambia. Prueba RED → GREEN en `FreeTextEditor.test.tsx`; web sin fallas nuevas.
- L44 (2026-12-10) — «Veo que pongo algo en el formulario y se escribe en el documento, si te dije que son cosas aisladas, uno no debe influir en el otro».
  - Era lo de L43; la pestaña del usuario seguía con el código anterior hasta recargarla.
  - Segundo seguro en `TemplateFormBuilder.tsx`: mientras la hoja no se ve, `body` lleva `data-editor-ui-surface` (`OUTSIDE_WORD`), y SuperDoc no recibe ninguna tecla de la página. Se quita al volver a «Documento» o al salir.
  - Comprobado en un navegador aparte: nombres, títulos, opciones, varias respuestas, párrafos, Ctrl+Z y teclas sin foco no cambian la hoja; al volver, la hoja escribe y deshace normal sin tocar el formulario. Prueba RED → GREEN en `TemplateFormBuilder.test.tsx`; web sin fallas nuevas.
- L45 (2026-12-10) — «ok hagamoslo, menos el de hora» (T8c, «Número» y «Fecha»).
  - El menú los ofrece juntos, al final. Una pregunta que ya fuera «Hora» sigue igual; solo no se ofrece.
  - «Número» con formato «Horas» no llegaba al formulario nuevo: ahora se guarda como `ajustes.formato: "horas"` (campo opcional; el formato normal no se escribe).
  - Probado en una pestaña aparte sin guardar: el menú, el formato, el número del docente (rechaza letras, signo y más de dos decimales) y el calendario. Pruebas RED → GREEN en `TemplateFormNumberDate.test.tsx` y `templateForm.test.ts`; web sin fallas nuevas (86, una menos); shared 294/294.
- L46 (2026-12-10) — «y acá sale esto, y eso que dentro no hay nada» (la pantalla «Plantilla de sílabo» sin editar mostraba las preguntas del Formulario aunque el Documento estaba en blanco).
  - Causa: esa pantalla seguía dibujando la plantilla vieja (`TemplateFormPreview.tsx`). Ahora muestra el documento de Word guardado, solo para leer (`TemplateDocumentEditor` con `readOnly`: sin cinta y sin poder escribir); en blanco si no hay ninguno. `TemplateFormPreview.tsx` se borró.
  - El esqueleto de carga pasa a ser una sola hoja, también en la pestaña «Documento». La guía señala la hoja nueva.
  - Comprobado en una pestaña aparte: la hoja sale igual que en «Documento», no deja escribir y vuelve después de «Ver como docente». Pruebas RED → GREEN en `AdminTemplatePage.test.tsx`, `TemplateWordEditor.test.tsx` y `DocumentLoadingSkeleton.test.tsx`; web sin fallas nuevas.
