# Defectos vistos en las pruebas de aceptación (2026-12-03)

Objetivo: arreglar los cinco defectos de la app que salieron al correr PA-01 a PA-19 en local. Rama: `main` (el usuario hace commit y push). Pruebas: Vitest (`apps/web`, `apps/api`, `packages/shared`), primero RED.

## Specs

- S1 — Guardar la plantilla no debe cambiar el texto: hoy se pierde el espacio después de «Fecha de entrega:» y «Fecha de revisión:» y el PDF sale «Fecha de entrega:04-12-2026» (antes del guardado salía con espacio). Visto en local al guardar dos veces desde la plantilla de Administración. Además, devolver los espacios a la plantilla local. Producción: solo informar si ya está afectada; no tocarla.
- S2 — A 1440 px con la barra lateral abierta, el título «Sílabos UEB» no debe montarse sobre la etiqueta de la cabecera («28 días» o «En pausa»). Se ve en la Figura 24 de la tesis.
- S3 — En «Vista previa» del sílabo del docente, pulsar «Enviar» con un campo obligatorio vacío debe avisar en esa misma vista. Hoy no muestra nada y la marca solo aparece al volver al editor.
- S4 — La ayuda que agrega el asistente de la plantilla a un campo debe verse en «Ver como docente» (y en el formulario del docente, si allí tampoco se ve).
- S5 — En «Paralelos y docentes», al cambiar de docente y pulsar «Cancelar» en la confirmación («¿Continuar con este cambio?»), la fila debe volver a mostrar al docente anterior. Hoy sigue mostrando al nuevo hasta pulsar «Cancelar edición».
- S6 — Aviso 1 del verificador: la ayuda de un espacio «Texto libre» no debe salir dos veces al docente (en `help` del campo y dentro del valor) cuando el espacio sigue visible en el formulario; solo se pasa al campo cuando el espacio desaparece al volverse texto simple.
- S7 — Aviso 2: guardar la plantilla no debe recortar los textos de `block_changes` (por ejemplo «FACULTAD: » y «Tipo de discapacidad: » de la tabla «identificacion»); lo demás de ese pedido se sigue recortando como hoy.
- S8 — Aviso 3: en «Paralelos y docentes», si se guarda el código o la jornada y luego falla el cambio de docente, la fila debe mostrar lo guardado (refrescar) además del error.
- S9 — Guardar una tabla aplicada desde la pestaña «Código» no debe recortar sus textos («FACULTAD: »). Respuesta del usuario: «Arreglar los dos (Recomendado)».
- S10 — El paso de plantilla de la lista de inicio no debe decir que un campo lo llena «Docente, Coordinación o Institucional»: Coordinación ya no llena campos; las opciones son «Docente» y «Nadie (texto fijo)». Lo mismo vale para los textos del asistente de la plantilla que nombran quién llena un campo.
- S11 — Accesibilidad (Lighthouse, T9 de la tesis): contraste de «28 días» en la cabecera (4,43:1, mínimo 4,5:1); salto de nivel de encabezado en «Mis sílabos»; la pestaña «1. Identificación institucional» del editor apunta a un panel que no está. El formato oficial de la plantilla (#4F81BD y su primera fila como título) se copia tal cual de PlantillaUEB y no se toca. Respuesta del usuario: «Arreglar y volver a medir (Recomendado)».
- S12 — ESLint sin errores ni advertencias en `apps/api`, `apps/web` y `packages/shared` (hoy 17 errores y 2 advertencias, todas variables sin usar).
- S13 — Cabeceras de seguridad en la web y la API (hoy ninguna; `X-Powered-By: Next.js`), sin romper ninguna pantalla.
- S14 — `docs/sistema.md` da el mismo número de rutas que el código (dice 188; `apiRoutes.json` tiene 177 y OpenAPI 203 operaciones).
- S15 — Las pruebas E2E vuelven a correr con los datos de hoy (fallan en la preparación: tarjeta «Software · SW-8» y `/rol` de teacher2). Solo se cambian las pruebas. Respuesta del usuario: «Arreglarlas y medir (Recomendado)».
- S16 — Aviso 3 del verificador de T6: las pestañas sin panel de `CoordinationSubjectProfilePage` y `AdminCareerNavigation` no deben apuntar (`aria-controls`) a un panel que no existe. Usuario: «Solo sería lo de las pestañas» (el contraste de `text-notice-foreground/80` queda como está).

## Tasks

- [x] T1 (S1, S4; ruta: escritor delegado, motivo: respaldo de contexto del padre y unidades en paralelo; la corrección de S1 en `http/input.ts` la aplicó el padre porque estaba fuera de la superficie) — RED→GREEN en `input.test.ts`, `assistantRoutes.test.ts` y `templateReads.test.ts`; plantilla local reparada. Risk: item 3 (`input.ts` lo usan todos los pedidos; solo se agregan dos patrones sin recorte).
- [x] T2 (S2, S3, S5; ruta: escritor delegado, mismo motivo) — RED→GREEN en `AppSidebarLayout.test.tsx`, `TeacherSyllabusDetailPage.test.tsx` y `ParallelCreationDialog.test.tsx`; comprobado en la app local a 1440, 1024 y 390 px; Risk: item 6 (el ancho real solo se ve a ojo).
- [x] T3 (todas; ruta: en línea) — docs/sistema.md al día (líneas 139, 144, 170 y 181; la ayuda y las guías no cambian). Suites: api 3091, web 1715 (+4 omitidas), shared 211; tsc y eslint limpios. Verificador independiente: S1–S5 PASS, sin bloqueos.
- [x] T4 (S6, S7, S8; ruta: escritor delegado, motivo: respaldo de contexto del padre) — los tres avisos del verificador. RED→GREEN en `input.test.ts`, `templateProvisioner.test.ts`, `templateReads.test.ts` y `ParallelCreationDialog.test.tsx`. Suites: api 3099, web 1716, shared 211. Verificador independiente: S6–S8 PASS, sin bloqueos. Risk: item 3 (`input.ts` lo usan todos los pedidos; solo se agrega un patrón sin recorte).
- [x] T5 (S9, S10; ruta: en línea) — S9: no había defecto; queda una prueba que lo fija. S10: RED→GREEN en `dashboard.test.ts` y `templateAssistant.test.ts`; `escenarios.json` al día. Suite api 3101; tsc limpio; eslint solo con el aviso que ya estaba (`_ignored` en `templateProvisioner.test.ts:223`). Risk: none (solo textos; los valores guardados «carrera» e «institucional» no cambian).
- [x] T6 (S11–S14; ruta: escritor delegado, motivo: unidades en paralelo con T7) — escrito; verificador independiente: S11–S14 PASS, sin bloqueos. Suites: api 3104, web 1722 (+4 omitidas), shared 211; tsc limpio; `pnpm -r run lint` sin problemas (comprobado también por el padre). Risk: item 2 (cabeceras de seguridad) e item 3 (firma de `profileTemplates` y `teacherEditableKeys`, consulta quitada en `InProgressWork`).
- [x] T7 (S15; ruta: escritor delegado, motivo: unidades en paralelo con T6) — pruebas E2E al día; solo cambian `apps/web/tests/e2e/**` (12 archivos, +320/−159). `E2E_PORT=3800 pnpm test:e2e`: 83 pasadas en 5,3 min; eslint de las pruebas limpio. Evaluación del árbol completo: `high` sin elemento de alto riesgo nombrado (solo pruebas), así que basta la verificación del escritor; RDD apagado. Risk: none.
- [x] T8 (S16; ruta: en línea) — RED→GREEN en `CoordinationSubjectProfilePage.test.tsx` y `CoordinationAcademicStructurePage.test.tsx`. Suite web 1724 (+4 omitidas); tsc y eslint limpios. Risk: none (solo atributos ARIA).

## Log

- L1 (2026-12-03) — Usuario: «Y puedes arreglar los defectos de la app?» (tras la lista de cinco defectos de T5 de `odd/tasks/tesis-al-dia-2026-12-02.md`, L12).
- L2 (2026-12-03) — T2 hecho. S2: el título era `absolute` centrado; ahora la cabecera es una rejilla de tres columnas desde `lg`, y el título se recorta con «…» si no cabe. S3: el resumen «Faltan N cosas» también sale en «Vista previa», y «Enviar» sube hasta él. S5: «Cancelar» en la confirmación cierra la edición de la fila; si se guardó el código y se canceló solo el docente, avisa «Paralelo actualizado.». docs/sistema.md al día (líneas 170 y 181).
- L3 (2026-12-03) — T1 hecho. S1: guardar no recortaba nada. Lo hacía el middleware de entrada del API con el borrador que la web manda al asistente de la plantilla (`draft`, fuera de `UNTRIMMED`); al pulsar «Aplicar» y «Guardar», esa copia recortada reemplazaba el texto de todos los campos. También quitó el espacio inicial de 9 textos de `conducta_etica`. Está en el código desde 5e7571a (2026-11-25). En la base local se devolvieron los espacios (`firmas`, `conducta_etica` y el preset «firmas») en una transacción que conserva `plantilla_modificada_en`. Producción: afectada solo si un administrador aplicó una propuesta del asistente y luego guardó; hay que revisarlo con consultas de solo lectura (con permiso del usuario). S4: `openShape` descartaba el espacio «Texto libre» con su ayuda; ahora `openSpaceHelp` la pasa a `teacherHelpOf`. Pendiente posible: `block_changes` tampoco está exento del recorte (no se ha visto fallar).
- L4 (2026-12-03) — Usuario: «Ok» (correr consultas de solo lectura en producción). Producción sin daño: ninguna propuesta del asistente de la plantilla aplicada; `firmas` y `conducta_etica` vigentes conservan sus espacios; el preset «firmas» de `definicion_plantilla` tiene «Fecha de entrega: ». No hace falta reparar datos allí.
- L5 (2026-12-03) — Verificador: sin bloqueos. Prueba diferencial de `input.ts` contra 13378e7: solo cambia lo que está bajo `draft.*.fields.*.content`. Avisos: (1) S4 podría repetir la ayuda si la copia de Coordinación conserva el espacio «Texto libre»; hoy no ocurre, porque desde 076aa75 Coordinación no llena campos del sílabo. (2) `block_changes` sigue recortándose (venía de antes). (3) Si `updateParallel` funciona y `replaceTeacher` falla, la fila no se refresca (venía de antes). Sin commit: lo decide el usuario.
- L6 (2026-12-03) — Usuario: «Arregla los 3 de paso».
- L7 (2026-12-03) — T4 escrito. S6: la ayuda pasa al campo solo cuando el docente ve el texto simple (se decide con `source`, o con `field.content` si `teacherDefault`). S7: nuevo patrón `block_changes.*.layout.*.text` en `UNTRIMMED`; sin él, guardar «identificacion» sin cambios daba 422. La prueba diferencial contra 13378e7 solo cambia esos textos. S8: `onChanged` antes de volver a lanzar el error. Suites: api 3099, web 1716, shared 211. docs/sistema.md (líneas 139, 144 y 181). Verificador en curso.
- L8 (2026-12-03) — Verificador: S6, S7 y S8 PASS, sin bloqueos. S7: con `input.ts` de 13378e7 las dos pruebas nuevas fallan («FACULTAD:» recortado y 422 en «identificacion»); con el cambio pasan. Comparación del parser con 128 cuerpos reales y forzados: ninguna diferencia fuera de `draft.*.fields.*.content…` y `block_changes.*.layout.*.text`. S6: solo se agrega `help` en los 7 casos de texto simple; las salidas de `draftPreview` y «Solo el docente» son idénticas a la base. S8: un solo `onChanged` y la fila queda abierta con el error. Avisos (venían de antes, fuera de S6–S8): (1) las tablas aplicadas desde «Código» se guardan en `block_code` y sus textos siguen recortándose («FACULTAD: » perdería el espacio); (2) el patrón también deja sin recortar un `.text` inventado bajo `block_changes`, que nada real produce; (3) una copia bloqueada de Coordinación que solo es un espacio lleva `help`, pero la web no la muestra porque no es editable. Sin commit: lo decide el usuario.
- L9 (2026-12-03) — Usuario, sobre los dos detalles: «Arreglar los dos (Recomendado)». S9: no había defecto. `block_code` está en `VERBATIM` y la ida y vuelta de «Código» ya la fija `templateBlockCode.test.ts`. El aviso 1 del verificador se equivocaba. Se agregó una prueba de guardado con `block_code` («FACULTAD: » y «Tipo de discapacidad: » intactos), que pasa sin cambios. S10, textos nuevos: `TEMPLATE_HINT` («Secciones y campos; en cada campo, «¿Quién lo llena?»: Docente o Nadie (texto fijo). …»); en el asistente de la plantilla, la descripción de `quien_llena` para el modelo, `RESPONSIBLE_LABELS` («Docente», «Nadie (texto fijo)»), y los mensajes «quien_llena debe ser…» y «Un campo «Nadie (texto fijo)» no lleva respuestas. Cámbielo a «Docente» o quite las respuestas.». docs/sistema.md no nombra estos textos. El worker local se recompila cuando termine T7 de la tesis, que está usando la app.
- L10 (2026-12-03) — Usuario: E2E «Arreglarlas y medir (Recomendado)»; detalles de la app «Arreglar y volver a medir (Recomendado)»; carga y ZAP «Repetirlas (Recomendado)». Empiezan T6 y T7.
- L11 (2026-12-03) — T6 escrito.
  - S11:
    - `--notice-foreground` pasa de `oklch(0.536 0.07 55)` a `oklch(0.532 0.07 55)` (4,52:1).
    - En «Mis sílabos», h3 → h2 con las mismas clases.
    - En el editor, `aria-controls` solo en la pestaña abierta, que apunta a la sección con `role="tabpanel"`.
    - Se aceptan las dos auditorías del formato oficial de la plantilla.
  - S12:
    - Se quitaron variables e imports sin uso.
    - Se quitó `_subjectId` de `profileTemplates` (unas 35 llamadas).
    - `InProgressWork` ya no consulta la asignatura.
  - S13:
    - En la web, `poweredByHeader: false` y `headers()`.
    - En la API, `useSecurityHeaders` en `main.ts`.
    - Cabeceras: nosniff, Referrer-Policy, SAMEORIGIN, Permissions-Policy, una CSP sin `script-src`/`style-src`/`form-action` y HSTS. Se mantienen los valores más estrictos que ya existían.
    - Producción hoy solo agrega `alt-svc`.
  - S14: `docs/sistema.md` dice 197 operaciones en `/api/v1` (203 con las de fuera) y explica las otras cuentas (177 y 238); `teacher` pasa a 16.
  - Aviso: 31 operaciones de Nest no están en `apiRoutes.json`.
  - RDD apagado (global).
- L12 (2026-12-03) — Verificador de T6: PASS en S11–S14, sin bloqueos.
  - Las cabeceras llegan en las 11 respuestas probadas de la API (401, 404, 500, Swagger, 302 de `/auth/callback`, OPTIONS y login), sin duplicados y sin cambiar el código de estado.
  - En el proxy de Next 16.4.6 gana la cabecera de la API.
  - El PDF en ventana emergente desde `blob:` se ve igual con la CSP nueva (Chrome 158).
  - 0,532 es el cambio mínimo que pasa 4,5:1.
  - Las 33 llamadas de `profileTemplates` están bien.
  - La consulta quitada solo podía fallar con un paralelo inexistente, y `paralelo_id` es NOT NULL con FK.
  - Avisos:
    1. `inheritPreviousPeriod` (`draftStart.ts:163`) tiene `subjectId` sin uso.
    2. El caché por `subject_id` en `inProgressWork.ts:617` ahora es redundante.
    3. Venía de antes: hay pestañas sin panel en `CoordinationSubjectProfilePage.tsx:325` y `AdminCareerNavigation.tsx:44`.
    4. Venía de antes: `text-notice-foreground/80` en `DeadlineBanner` y `ReviewCommentNotice` da unos 3,16:1.
    5. ZAP probablemente avisará que la CSP no tiene `default-src`.
  - En la corrida completa del verificador falló `lock.test.ts` (inestable, AGENTS.md); solo, pasa.
- L13 (2026-12-03) — Usuario: «Solo sería lo de las pestañas». En el proyecto de carrera de Coordinación, la pestaña abierta apunta al `fieldset` de la sección (`id="ficha-seccion"`, `aria-labelledby` hacia esa pestaña) y las demás no tienen `aria-controls`. Las pestañas de la carrera del administrador cambian de pantalla, así que ninguna lleva `aria-controls`. Ya no queda ninguna pestaña sin panel que apunte a algo que no existe.
- L14 (2026-12-03) — T7 terminado: 83/83 E2E. La contraseña de los certificados de `.firmas` es la de las cuentas locales (nota en AGENTS.md, sin escribirla). docs/sistema.md: 86 → 83 pruebas. Respaldo de la base local antes de las E2E en `~/respaldos/silabos/local-2026-12-03-antes-e2e.dump`. Evidencia en `temp/tesis/mediciones/2026-12-03/e2e-playwright.txt`. Las 8 tareas quedan hechas.
