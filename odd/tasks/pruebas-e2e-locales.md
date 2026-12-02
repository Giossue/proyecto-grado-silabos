# Pruebas E2E locales con Chrome DevTools

Después de terminar el editor de plantilla y los cambios pendientes, se prueba la app completa en local con los navegadores Chrome DevTools MCP por rol (Admin, Coordinador, Docente, Bibliotecario). Se recorren todos los módulos y los casos de elaboración, revisión y gestión de sílabos. Rama: main; el usuario decide commit y push.

## Specs

- S1 — Pedido (2026-12-02, textual): «Ok, cuando acabes todo, quiero que hagas pruebas E2E usando chrome devtools, la idea es que de manera local hagas pruebas de todos los modulos, de todos los casos posibles que podrían pasar en el proceso de elaboración, revisión y gestión de los sílabos».
- S2 — Alcance (a precisar en T1, con un mapa de módulos y flujos):
  - Gestión: Admin (periodos, procesos de sílabos con apertura, pausa y reanudación, plantilla con el editor nuevo, carreras, usuarios, configuración) y Coordinación (malla, proyecto de carrera, docentes y paralelos).
  - Elaboración del docente: llenar campos, tablas, semanas, guardado, vista previa, asistente, documentos de apoyo y envío con firma.
  - Revisión: Biblioteca y luego Coordinación, aprobar, pedir corrección, corregir y reenviar, firma `.p12`, PDF y Word.
  - Casos límite: permisos por rol, plazos, pausa con cambios de plantilla, conflictos de versión, campos bloqueados, validaciones y errores.
- S3 — Solo en local, con la base local y las cuentas de prueba. No se toca producción. Antes se respalda la base local, para dejarla como estaba si las pruebas cambian datos.
- S4 — Cada fallo encontrado se reproduce, se documenta y se corrige con su prueba (ODD); el resultado se reporta caso por caso.

## Casos (T1)

Estados del sílabo: `sin_iniciar | borrador | en_revision | correccion_solicitada | aprobado`; la etapa de revisión (biblioteca, coordinacion, docente) se calcula (`reviewStageOf`). Proceso institucional: `abierto | pausado | cerrado`; la convocatoria de carrera: `preparacion | abierto | cerrado`. La pausa bloquea edición, envío y decisiones; el plazo bloquea solo al docente; la plantilla solo se guarda en pausa.

Admin
- A1 Abrir un proceso con fechas → `abierto` y sílabos creados. A2 Abrir un segundo → bloqueado. A3 Plantilla inutilizable → 422.
- A4 Pausar → docentes, revisores y proyecto de carrera bloqueados. A5 Reanudar sin cambios → `abierto`.
- A6 En pausa: cambiar la plantilla, revisar impacto, guardar, reanudar → confirmación `plantilla_cambiada`; enviados y aprobados vuelven a borrador con su texto.
- A7 Prórroga con fecha pasada, igual y posterior al período → tres 422. A8 Prórroga válida → nuevo plazo visible al docente.
- A9 Finalizar desde abierto y desde pausa → `cerrado`, solo consulta. A10 «Prorrogar y reabrir» un cerrado. A11 Eliminar un abierto → sílabos borrados y aviso; no se ofrece en cerrado.
- A12 Editor de plantilla con proceso abierto → bloqueado. A13 Importar JSON válido e inválido. A14 «Ver como docente» y vista previa iguales al formulario.
- A15 Facultad con logo, carrera, importación Excel. A16 Usuario coordinador y reemplazo de coordinador. A17 Docente desactivado no se ofrece en paralelos.
- A18 Ajustes (Koha, asistente, hora del resumen) persisten. A19 `/admin/carreras/X/*` igual a Coordinación, sin revisar.

Coordinación
- C1 Malla, materias, prerrequisitos, importación. C2 En pausa: la malla se edita; el proyecto de carrera queda de solo lectura.
- C3 «El docente puede editar» encendido → editable para el docente. C4 Apagado → bloqueado; con texto propio del docente pide confirmar (`purge_required`).
- C5 Opciones del docente (sin opciones avisa). C6 «Llenar un campo» en varias materias con confirmación.
- C7 Paralelos en lote y asignación de docente (también sin cuenta activada) → crea su sílabo. C8 Abrir la carrera sin logo o sin docente → bloqueado.
- C9 Documentos de apoyo: subir, renombrar, reemplazar, borrar. C10 Aprobar: sin fecha no firma; con fecha y .p12 pasa a firma del docente.
- C11 Solicitar corrección con los tres destinos. C12 Comparar versiones. C13 Reiniciar un aprobado (no se ofrece en otros estados). C14 Revisión de otra carrera → 403. C15 Historial e historial de versiones.

Docente
- D1 Abrir un sílabo nuevo (sigue «Sin iniciar», editable). D2 Herencia del período anterior campo por campo. D3 «Copiar desde paralelo».
- D4 Textos, filas, semanas, círculos, números sugeridos; persisten al recargar. D5 Guardar lo mismo no cambia el estado. D6 Dos pestañas → 409 y recarga.
- D7 Enviar incompleto y sin fecha de entrega → lista de errores. D8 Fecha de entrega en la vista previa y congelada al enviar. D9 Enviar → en revisión, solo lectura.
- D10 Corrección: aviso de «No ha cambiado nada»; con cambios, nueva revisión. D11 «Firmar y finalizar» → aprobado, PDF y Word. D12 Clave .p12 errónea → error en el campo.
- D13 Asistente (límite 20/día). D14 Búsqueda Koha agrega libro. D15 Documentos de apoyo solo lectura. D16 Historial solo con sus sílabos.

Biblioteca
- B1 Firmar y enviar a Coordinación. B2 Devolver con motivos por libro. B3 Revisión antigua «solo consulta». B4 Historial «Solo los míos» / «Toda la biblioteca».

Bordes
- E1 Rutas y API de otro rol → 403. E2 Plazo vencido bloquea editar y enviar; prórroga lo devuelve. E3 Pausa bloquea enviar, verificar y aprobar.
- E4 Borrador con plantilla anterior (vista archivada) se puede enviar. E5 Dos revisores a la vez. E6 Docente que ya no tiene el paralelo → 403. E7 Docente con dos carreras cambia de rol.

Sospechas del mapa (sin ejecutar): (1) confirmada leyendo el código: `writtenBySql` en el historial (`teacherSyllabusQueries.ts:106`, `syllabusSql.ts:82-85`) muestra al docente B el borrador sin enviar de A al reasignar el paralelo, y A lo pierde; `mayView` deja abrirlo. (2) Enviar en pausa responde 403 genérico en vez del mensaje de pausa (`submission.ts:122-139`). (3) «Firmar y finalizar» no revisa el plazo (`submission.ts:256`), quizá a propósito.

## Tasks

- [x] T1 (explorador, por el tamaño del mapa) — Mapa de módulos y lista de casos (por rol y por estado del sílabo).
- [x] T2 (inline; `~/respaldos/silabos/local-antes-de-pruebas-2026-12-02.dump`) — Respaldo de la base local y preparación de datos de prueba.
- [ ] T3 — Recorrido E2E por rol con Chrome DevTools, con su registro.
- [ ] T4 — Corrección de fallos encontrados, con pruebas.

## Log

- L1 (2026-12-02) — Pedido: ver S1. Empieza cuando terminen el guardado fiel, los círculos del punto 9 y las fases T2–T4 del editor de plantilla.
- L2 (2026-12-02) — Caso a revisar en las E2E: la lista de sílabos anteriores del docente (`writtenBySql`) puede mostrar el borrador sin enviar de otro docente que tuvo antes el paralelo. Ya pasaba antes. Si se confirma, decidir con el usuario si se corrige con la regla `authoredBySql`.
- L3 (2026-12-02) — Usuario, sobre el historial (`writtenBySql`): «Sí, solo lo suyo». Se corrige con la regla `authoredBySql`.
- L4 (2026-12-02) — Bloque 1 (D, B, C10–C15, E5, E6; escritor de pruebas delegado, navegadores por rol): 14 PASS, 3 FAIL, 6 PASS con defecto, 5 BLOCKED (D2, D16, C14: no hay período anterior ni otra carrera con sílabos).
  - F1 (C11): «Solicitar corrección» de Coordinación responde 500 con los dos destinos: el trigger `proteger_revision_silabo` no admite la columna `correccion_destino` (migración 20261130120000), PG 23514 en `reviewDecisionStore.ts:87`. Probablemente igual en producción.
  - F2 (C13): «Reiniciar sílabo» borra el sílabo aprobado (revisiones, firmas, PDF) con un clic, sin confirmar.
  - F3: `apps/web/src/lib/apiVisit.ts:80-97` reenvía todo `purge_required` con `confirm_purge:true` sin preguntar; al cambiar el docente de un paralelo se borró el borrador del docente anterior (docs/sistema.md lo describe como intencional para «los demás avisos»). Decisión del usuario pendiente.
  - E6: con 403 la página del docente queda en «Cargando contenido…». 404 de la API expone el nombre de clase de Laravel.
  - UX: sin lista resumen de errores al validar; aviso de fecha de revisión no dice por qué está deshabilitado; fecha de revisión puede ser anterior a la de entrega; sin aviso de éxito tras firmar Biblioteca/Coordinación; revisión antigua de Biblioteca no dice «solo consulta»; documentos de apoyo sin vista no se pueden abrir; textos de avisos («1 paralelos creados», «Registro académico creado…», «justificación» vs «Comentario»); ISBN partido; el docente no ve que Coordinación ya aprobó y falta su firma; no se comprueba que el titular del certificado sea el usuario que firma.
  - Datos que quedaron: el sílabo original de Álgebra lineal A fue borrado por el reinicio (C13); A nuevo en borrador con el contenido copiado; B pasó a LUIS (sin_iniciar); 0 revisiones.
- L5 (2026-12-02) — Decisiones del usuario: borrados automáticos (F3) → «Preguntar antes»: todo `purge_required` muestra qué se pierde y pide «Continuar» o «Cancelar»; fecha de revisión anterior a la de entrega → «Dejarlo libre». Correcciones U1–U4 (corrección 500, confirmar reinicio, historial solo lo suyo, 403 sin carga infinita) delegadas a un escritor (motivo: respaldo de contexto).
- L6 (2026-12-02) — Usuario: «si hazlo» a la propuesta de mejoras. Tanda 1 (tras los dos escritores en curso): (1) resumen de errores al validar con enlaces y pestañas marcadas; (2) franja «Coordinación aprobó su sílabo. Solo falta su firma»; (3) aviso de éxito al firmar en Biblioteca y Coordinación; (4) textos: «1 paralelo creado», aviso correcto al cambiar docente, «comentario» en vez de «justificación», sin «Server Error» en inglés, «Devuelto al docente»; (5) revisión antigua de Biblioteca «solo consulta»; (6) números (ISBN) sin cortarse; (7) «Recargar borrador» no deja aviso de cambios sin guardar. Tanda 2: (8) documentos de apoyo sin vista: descargar el original y revisar por qué no se generó la vista; (9) 404 sin nombre interno de clase; (10) evento de firma final en el historial de versiones. (11) Supuesto: se toma la recomendación — avisar (sin bloquear) cuando el titular del certificado no coincide con el usuario.
- L7 (2026-12-02) — Escritores de vuelta. U1: migración `20261202130000_correccion_destino_editable` (recrea el trigger con `correccion_destino`; solo local; comprobado con psql y ROLLBACK). U2: «¿Reiniciar sílabo?» con lo que se borra. U3: historial y permiso de ver con `authoredBySql` (`writtenBySql` eliminado); límite: A tampoco ve su borrador sin enviar tras el cambio de paralelo (la base no guarda su autor). U4: 403 muestra «No tiene acceso a este sílabo…». F3: `askPurge` + `PurgeConfirmDialog`; las 10 pantallas que llaman tratan «Cancelar» como «no pasó nada» (guardas `isPurgeCancelled`, prueba en `ParallelCreationDialog.test.tsx`, RED observado). Suites: API 2966, web 1658 (+4 omitidas); tsc y eslint limpios.
- L8 (2026-12-02) — Verificación independiente de U1, U3 y F3: las tres PASS, sin bloqueos. Avisos: (U3) un docente anterior pierde acceso a un sílabo que envió si después hubo corrección, cambio de plantilla o reenvío del docente nuevo — consecuencia de «solo lo suyo»; (F3) una pregunta abierta sigue abierta si se navega con «Atrás», y una sin responder retiene las siguientes. Tanda 1 de mejoras (1–7) en curso con un escritor.
- L9 (2026-12-02) — Tanda 1 hecha (escritor): (1) resumen «Faltan N cosas» con enlaces y pestañas con contador; error del radio con el nombre de la pregunta; (2) franja «Coordinación aprobó su sílabo. Solo falta su firma.»; (3) avisos de éxito después de navegar en Biblioteca y Coordinación; (4) «1 paralelo creado», «Docente del paralelo cambiado.», «Docente asignado al paralelo.», «El campo comentario…», error 500 en español, «Sílabo devuelto al docente.»; (5) `newer_submission` y «Hay un envío más reciente · solo consulta»; (7) «Recargar borrador» limpia lo pendiente. Sin hacer, por ser decisiones previas con prueba: los «;» de los motivos de Biblioteca se cambian por «,» a propósito (`withoutSemicolons`, las líneas se unen con «; »); el ISBN se parte porque la columna es angosta y la regla `overflow-wrap: anywhere` del contenedor angosto evita la barra horizontal (`appTableFit.test.ts`). Restos arreglados en línea: lista de claves en `reviewDetails.test.ts`, tipo `newer_submission` en `api/library.ts`, texto Swagger. API 2968, web 1664 (+4), shared 184.
- L10 (2026-12-02) — Usuario: «Estos que salen como completo podemos hacer que salgan en verde [captura]». Hecho: en «Horas de la asignatura», cada hora completa va en verde (`text-success-soft-foreground`, `BlockForm.tsx`), prueba en `FieldResponseEditor.test.tsx`; comprobado en el navegador. Falta la línea en `cambios-solicitados.md` (el escritor de la tanda 2 lo está editando).
- L11 (2026-12-02) — Tanda 2 (escritor): (9) todo 404 «No query results for model […]» responde «No se encontró el registro.» (`jsonError` en `responses.ts`; 42 aserciones en 31 pruebas actualizadas); (10) evento «Docente firmó y finalizó» en el historial de versiones y etiqueta «Formato institucional aprobado»; (11) aviso no bloqueante cuando el titular del certificado no coincide con el usuario (`holderName.ts`, segundo clic firma); (8b) causa: los dos .xlsx sin vista se subieron cuando Gotenberg no respondía (3 intentos en ~35 s); hoy convierten bien; se regeneran con «Reemplazar». (8a) descargar el original: pendiente, sus archivos están en `apps/api/src/server/academic/`. API 2971, web 1669 (+4).
- L12 (2026-12-02) — (8a) hecho: `GET support-documents/:document/download` (mismo permiso que `/view`), «Descargar» en la tabla de Coordinación (icono con tooltip, por la preferencia de la tabla) y en la lista del docente (icono y texto); sin vista, el título descarga. La web guarda «título.extensión» (apiBlob no lee `Content-Disposition`). Guía actualizada. API 2976 (+1 prueba de tiempos `lock.test.ts` que pasa sola), web 1669.
- L13 (2026-12-02) — Usuario: «En los campus me dijeron que sea una serie de opciones a elegir, sin editar sería, y los nombres los tenía en una migración hace tiempo en /home/giossue/Documentos/proyecto-grado-silabos-backend/, era un emun, esos tocaría poner a nivel institucional en la plantilla, no de carrera». Hecho: `nombre_campus` pasa a respuesta «elegir una» de la plantilla (desplegable) con los 5 valores de `CampusLocation.php`; local probado (elegir y ver en la tabla de identificación); `officialTemplate.json` y copias de referencia regeneradas (API 2977). Producción, con «Aplicar y que elijan ellos»: respaldo `produccion-2026-12-02-0857-antes-campus-lista.dump`, plantilla guardada (impacto: 3 en curso, lose 3 = el campus escrito a mano), proceso abierto de nuevo; comparación texto por texto: solo se perdió el campus de los 3 borradores; el sílabo sin iniciar se recreó con los mismos textos. La llamada a «pausar» respondió 403 aunque el guardado funcionó (el proceso parecía ya pausado); revisar.

