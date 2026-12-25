# Que no se pierda lo que escribe el docente

Cerrar los casos en que lo escrito por el docente todavía se perdía: fallos de conexión, salidas de la pantalla, reemplazos, cambios del formulario y cambios de docente. Rama: main. Pruebas: vitest y ensayo sobre una copia de producción. Complementa `que-borra-o-devuelve-un-silabo.md`.

## Specs

- S1 — Pedido (2026-12-25), textual: «ahora quiero revisar por decirlo la permanencia de lo que escribe el docente, se complementa con lo que hiciste, es decir, cuando se pierde o se mantiene lo que escribió el docente en sus sílabos, así mismo mira los escenarios que existen, y proponme mejoras». Tras la tabla de 9 casos y 5 mejoras, y de explicar la tabla nueva: «ok hazlo todo».
- S2 — **Copia en el navegador.** Todo cambio que el servidor aún no confirma queda en el equipo, separado por persona y sílabo. Al volver a abrir el sílabo se recupera solo si nada cambió desde entonces; si cambió, se pregunta mostrando el texto. Se borra al guardarse y al cerrar sesión.
- S3 — **Reintento.** Si falla la conexión o el servidor, se reintenta solo, cada vez más espaciado, y enseguida al volver internet o la pestaña. El mensaje dice que lo escrito está a salvo en el equipo.
- S4 — **Salir.** «Atrás», cambiar de rol y cerrar sesión guardan antes lo pendiente. Si al cerrar sesión no se pudo guardar, se avisa.
- S5 — **Bloqueo.** Si el guardado se rechaza porque ya no se puede editar, la pantalla dice el motivo real (pausa, plazo, cierre) y que lo último no se guardó.
- S6 — **Versiones anteriores.** Tabla `versiones_silabo` (aprobada por el usuario el 2026-12-25): copia de lo escrito antes de que se reemplace o se borre (copia de otro paralelo, recuperación, cambio de la plantilla, cambio de docente) y mientras escribe: una por hora de trabajo y al borrar una respuesta larga; de los días pasados queda la última de cada día. Los envíos no se copian: se listan desde `revisiones_silabo`. Al abrir un proceso nuevo se borran las de los procesos finalizados, menos las de quien dejó un paralelo.
- S7 — El docente las abre en el menú de tres puntos de su sílabo («Versiones anteriores»): lista, lo distinto a lo actual y «Recuperar», una respuesta o todo. Recuperar guarda antes lo que había y nunca borra lo escrito después en otras respuestas.
- S8 — El docente que deja un paralelo conserva lo que escribió: lo consulta en «Mis sílabos» («Paralelos que ya no están a su cargo»), haya llegado otro docente o no, y, si vuelve a dictar esa materia, su sílabo empieza con eso.
- S9 — **Cambios del formulario.** Se conserva la respuesta cuando se corrige una errata de una opción (una letra, y se confirma antes) o solo cambian mayúsculas, tildes o signos; cuando una pregunta se elimina y se vuelve a crear con el mismo nombre en su sección, y al pasar entre lista, párrafo y respuesta corta. Una opción parecida pero distinta no se toma por la misma. Lo que no se pueda conservar queda en «Versiones anteriores».
- S10 — La confirmación de Administración dice qué preguntas pierden respuestas, qué opciones cambian de texto y en cuántos sílabos.
- S11 — **Deshacer** al quitar una fila o una respuesta con contenido.
- S12 — **Otra malla.** El sílabo de una materia que pasó a otra malla de la misma carrera empieza con lo que ese docente escribió antes, si el nombre de la materia es el mismo.

## Diseño

- Para saber qué cambió entre el formulario con que se respondió y el nuevo hace falta el anterior, que hoy se sobrescribe: `convocatorias_universidad.formulario_proceso` guarda el formulario con que se responde en ese proceso (se fija al abrir, reanudar y reabrir). Es una columna, no estaba en lo conversado: se informa al usuario antes de llevarlo a producción.
- `versiones_silabo.formulario` solo se llena cuando el formulario cambió después de guardar la versión; vacío significa «el del proceso».
- Un sílabo que se elimina deja su versión con `silabo_id` vacío; el paralelo, el proceso y la persona siguen identificándola.

## Tasks

- [x] T1 (S2–S5) — web: copia local (`unsavedAnswers.ts`), reintento, salidas (`pendingWork.ts`) y mensajes.
- [x] T2 (S11) — web: deshacer (`toast.undo`).
- [x] T3 (S6, S8) — base y API de versiones (`syllabusVersionStore.ts`, `syllabusVersions.ts`).
- [x] T4 (S9, S10) — formulario: correspondencias (`formChanges.ts`) y confirmación (`lostQuestions` en `templateImpact.ts`).
- [x] T5 (S12) — otra malla (`sameSubject`, `previousAnswers`).
- [x] T6 (S7, S8, S10) — web: ventana (`SyllabusVersionsDialog.tsx`), lista de paralelos dejados y confirmación.
- [x] T7 — ayuda, guías, reglas, documento técnico, ensayo en copia y revisión independiente (L4, L5).

## Log

- L1 (2026-12-25) — Comprobado antes de cambiar: salir con «Atrás» antes de 0,7 s no guarda nada; tras un fallo de red no hay reintento ni copia; con un 403 el aviso siempre dice «en pausa» y no que faltó guardar; con el formulario real, eliminar y recrear una pregunta, cambiar el texto de una opción o pasar entre párrafo y lista borra la respuesta.
- L2 (2026-12-25) — Decisiones al implementar. La copia mientras escribe es por hora y no por día, como se había conversado: un día entero es mucho que perder. Se añadió el motivo `respuesta_borrada`, porque borrar un texto largo sin querer y seguir escribiendo no lo cubría ningún otro. Recuperar mezcla en vez de reemplazar: así nadie pierde la tarde por traer un párrafo de la mañana. La materia de otra malla se reconoce solo por su nombre. Las llaves de `versiones_silabo` a paralelo, proceso y cuenta son `RESTRICT`: lo que tiene una copia no se elimina.
- L3 (2026-12-25) — Había dos `createProcess`: el que usa la aplicación (`modules/processes/processes.repository.ts`) y el del cierre automático (`processQueries.ts`); los dos fijan el formulario del proceso.
- L4 (2026-12-25) — Ensayo con las funciones reales sobre una copia de producción (5 sílabos, respuestas de 3 a 12 KB): avance por hora y poda del día anterior, borrado de una respuesta larga, corrección de lo enviado, copia de otro paralelo, recuperación, cambio de docente y regreso, cambio del formulario (opción corregida, pregunta recreada, párrafo a lista, pregunta eliminada), materia en otra malla y proceso nuevo. En todos quedó lo esperado y otra persona recibe 404. El relleno de `formulario_proceso` coincide con el del último envío.
- L5 (2026-12-25) — Revisión independiente de `cb36cc73` y `f309b165`: 20 hallazgos, uno grave, todos corregidos y comprobados con los mismos guiones del revisor. Grave: una opción parecida («Presencial» → «Presencial/Virtual», «inductivo» → «deductivo») se tomaba por corregida y cambiaba la respuesta sin avisar; ahora solo pasa el mismo texto o una errata de una letra, y la errata se confirma. Medianos: el aprobado que hereda otro docente dejaba a la autora sin copia y al nuevo sin acceso a las suyas; un guardado del mismo segundo que el reemplazo pasaba el trabajo al docente nuevo; un sílabo abierto sin escribir no guardaba copia aunque los textos lo prometían; lo que quitó la plantilla se perdía si además cambiaba el docente; una copia igual a un avance se omitía y la poda la borraba; y el reintento tras una respuesta perdida acababa en un falso conflicto. Menores: texto viejo que volvía tras copiar otro paralelo, cambio de tipo de pregunta, filas vacías, aviso «Sin conexión» que no se quitaba, esperas sin límite, texto del equipo que no se mostraba si el sílabo ya se había enviado, «Deshacer» sobre un valor viejo, lo enviado que no aparecía entre las versiones, salidas por «Docentes» o por el rol, la fusión de carreras, preguntas del mismo nombre en otra sección, número que pasa a tabla y procesos abiertos durante el despliegue. Además, al cerrar sesión se vacía lo que quedaba en memoria.
- L6 (2026-12-25) — Límite conocido: si el paralelo pasa a otro docente mientras el anterior estaba sin conexión, lo último que no llegó al servidor solo se muestra en la pestaña donde lo escribió.
- L7 (2026-12-25) — En producción con autorización del usuario («sí»): respaldo, ensayo de la migración sobre él, `20261225220000_versiones_silabo` aplicada y después el push hasta `2ac1d2c3`. Los 5 sílabos quedaron idénticos (misma huella antes y después) y las rutas nuevas responden.
