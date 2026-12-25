# Qué borra un sílabo o lo devuelve a borrador

Que un cambio de administración no borre trabajo ya hecho: menos casos que borran, y los que devuelven a borrador conservan todo. Rama: main. Pruebas: vitest y ensayo de cada caso sobre una copia de producción.

## Specs

- S1 — Pedido (2026-12-25), textual: «quiero revisar una cosa, el que hace que se borreo regrese un silabo a borrador, porfa revisa y enlistamelo de manera sencilla y de paso si algunas las modificamos». Propuesta de 8 cambios aceptada con «ok hazlo».
- S2 — Cambiar el código o la jornada del paralelo: los que están en revisión o aprobados vuelven a borrador con sus respuestas y su historial. Antes se borraban.
- S3 — «Reiniciar sílabo» pasa a «Devolver a borrador»: solo aprobados, y el docente lo recibe con lo que escribió. Antes quedaba vacío.
- S4 — Reemplazar al coordinador: lo que el anterior aprobó y firmó sigue valiendo; el nuevo revisa solo lo pendiente. Antes se deshacían sus aprobaciones, también en los terminados.
- S5 — Cambios de la malla: los que están en revisión o aprobados vuelven a borrador y conservan su historial, como con la plantilla. Uno en «Corrección solicitada» sigue así, con sus comentarios, y solo toma los datos nuevos.
- S6 — Si el mismo docente vuelve a un paralelo que se había quedado sin docente, recupera su sílabo.
- S7 — Apagar «Genera sílabo» no se permite si un sílabo de esa materia ya tiene contenido. Los que nadie empezó se eliminan, con confirmación.
- S8 — Cambiar de docente: el nuevo empieza de cero (decisión del usuario, 2026-12-12), salvo si el sílabo está aprobado: ese se conserva.
- S9 — Las fechas de un periodo con un proceso abierto, en pausa o finalizado no se cambian. Antes, guardarlas en pausa borraba todos sus sílabos; ninguna pantalla lo permitía.
- S10 — Al reabrir un proceso finalizado se aplican estas mismas reglas.
- S11 — Lo de la plantilla queda igual (`cambios-de-plantilla.md`).

## Reglas que quedan

| Qué pasa | Sin iniciar | Borrador | Corrección solicitada | En revisión | Aprobado |
|---|---|---|---|---|---|
| Otro docente en el paralelo | de cero | de cero | de cero | de cero | se conserva |
| Vuelve el mismo docente | igual | igual | igual | igual | igual |
| Código o jornada del paralelo | datos nuevos | datos nuevos | datos nuevos | a borrador | a borrador |
| Datos de la materia o prerrequisitos | datos nuevos | datos nuevos | datos nuevos | a borrador | a borrador |
| Apagar «Genera sílabo» | se elimina | no se permite | no se permite | no se permite | no se permite |
| «Devolver a borrador» | — | — | — | — | a borrador |
| Reemplazar al coordinador | igual | igual | igual | igual | igual |

«A borrador» conserva respuestas, envíos, firmas, comentarios y PDF anteriores.

## Tasks

- [x] T1 (S2, S3, S5, S6, S8) — `inProgressWork.ts`: una sola forma de devolver a borrador (`sendBackToDraft`) y cambio de docente.
- [x] T2 (S4) — se quitó el traspaso de aprobaciones al reemplazar al coordinador (`coordinationHandover.ts`).
- [x] T3 (S7, S9) — «Genera sílabo» y fechas del periodo.
- [x] T4 (S10) — reapertura (`reopenCatchUp.ts`).
- [x] T5 — pantallas, textos, ayuda, reglas y documento técnico.
- [x] T6 — ensayo de cada caso y de lo que ve cada rol sobre una copia.
- [x] T7 — revisión independiente y corrección de sus hallazgos (L6).

## Log

- L1 (2026-12-25) — Repaso con las funciones reales sobre una copia de producción y un sílabo en cada estado. Hallazgos que motivan los cambios: corregir la letra de un paralelo borraba un aprobado; guardar las fechas de un periodo en pausa, sin cambiarlas, borraba todos sus sílabos; un cambio de malla quitaba los comentarios de una corrección pedida; poner otra vez al mismo docente borraba su trabajo.
- L2 (2026-12-25) — Quitar a un docente deja su asignación inactiva en vez de borrarla: así se sabe si vuelve la misma persona (`lastTeacherUser`). No hizo falta migrar: la columna ya existía. Las asignaciones quitadas antes de este cambio no se recuerdan.
- L3 (2026-12-25) — Al volver a borrador se borran los avisos que dejan de ser ciertos (por revisar, por firmar, PDF). La base prohíbe borrar avisos sin `app.reinicio_institucional`; se enciende solo para esa instrucción.
- L4 (2026-12-25) — Si el PDF se termina de generar cuando el sílabo ya volvió a borrador, se guarda pero no avisa «Sílabo aprobado» (`stillApproved` en `syllabusExport.ts`).
- L5 (2026-12-25) — Ensayo de lo que ve cada rol con un sílabo devuelto: sale de las colas de Coordinación y Biblioteca, el docente lo edita, cuenta como pendiente suyo y al reenviarlo crea la revisión 2. Uno con corrección pedida conserva sus comentarios aunque cambie la malla.
- L6 (2026-12-25) — Revisión independiente de `118a0488`: un fallo grave y ocho menores, todos corregidos. (1) Un aprobado podía quedarse sin PDF si su paralelo tomaba la letra que otro dejó libre: el PDF ya no se busca por ruta y nombre, sino por su exportación. (2) «Vuelve el mismo docente» miraba quién tuvo el paralelo por última vez y no quién escribió el sílabo; ahora cuenta quien lo llevaba al último guardado, también al finalizar sin docente y al desactivar una carrera. (3) En la ventana del paralelo se cambia primero el docente y después la letra, para no borrar un aprobado. (4) Apagar «Genera sílabo» pregunta junto lo que se elimina y lo que vuelve a borrador. (5) Reabrir pregunta también por los que se eliminan sin iniciar. (6) La verificación de una firma responde con los datos del documento firmado. (7) La asignación en lote no pregunta cuando el docente recupera su sílabo. (8) «Devolver a borrador» avisa si el plazo venció. (9) `temp/sistema.md` ya no se contradice. Además: un sílabo «Sin iniciar» que solo trajo lo del periodo anterior no cuenta como contenido, y si la materia ya no genera sílabo el docente nuevo no recibe uno vacío.
