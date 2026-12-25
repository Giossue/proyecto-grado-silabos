# Que no se pierda lo que escribe el docente

Cerrar los casos en que lo escrito por el docente todavía se perdía: fallos de conexión, salidas de la pantalla, reemplazos, cambios del formulario y cambios de docente. Rama: main. Pruebas: vitest y ensayo sobre una copia de producción. Complementa `que-borra-o-devuelve-un-silabo.md`.

## Specs

- S1 — Pedido (2026-12-25), textual: «ahora quiero revisar por decirlo la permanencia de lo que escribe el docente, se complementa con lo que hiciste, es decir, cuando se pierde o se mantiene lo que escribió el docente en sus sílabos, así mismo mira los escenarios que existen, y proponme mejoras». Tras la tabla de 9 casos y 5 mejoras, y de explicar la tabla nueva: «ok hazlo todo».
- S2 — **Copia en el navegador.** Todo cambio que el servidor aún no confirma queda en el equipo, separado por persona y sílabo. Al volver a abrir el sílabo se recupera solo si nada cambió desde entonces; si cambió, se pregunta mostrando el texto. Se borra al guardarse y al cerrar sesión.
- S3 — **Reintento.** Si falla la conexión o el servidor, se reintenta solo, cada vez más espaciado, y enseguida al volver internet o la pestaña. El mensaje dice que lo escrito está a salvo en el equipo.
- S4 — **Salir.** «Atrás», cambiar de rol y cerrar sesión guardan antes lo pendiente. Si al cerrar sesión no se pudo guardar, se avisa.
- S5 — **Bloqueo.** Si el guardado se rechaza porque ya no se puede editar, la pantalla dice el motivo real (pausa, plazo, cierre) y que lo último no se guardó.
- S6 — **Versiones anteriores.** Tabla `versiones_silabo` (aprobada por el usuario el 2026-12-25): copia de lo escrito antes de que se reemplace o se borre (copia de otro paralelo, recuperación, cambio de la plantilla, cambio de docente) y mientras escribe: una por hora de trabajo; de los días pasados queda la última de cada día. Los envíos no se copian: ya están en `revisiones_silabo`.
- S7 — El docente las abre en el menú de tres puntos de su sílabo («Versiones anteriores»): lista, contenido y «Recuperar», una respuesta o todo. Recuperar guarda antes lo que había.
- S8 — El docente que deja un paralelo conserva lo que escribió: lo consulta en «Mis sílabos» y, si vuelve a dictar esa materia, puede recuperarlo.
- S9 — **Cambios del formulario.** Se conserva la respuesta cuando se corrige el texto de una opción, cuando una pregunta se elimina y se vuelve a crear con el mismo nombre, y al pasar entre lista, párrafo y respuesta corta. Lo que no se pueda conservar queda en «Versiones anteriores».
- S10 — La confirmación de Administración dice qué preguntas pierden respuestas y en cuántos sílabos.
- S11 — **Deshacer** al quitar una fila o una respuesta con contenido.
- S12 — **Otra malla.** El sílabo de una materia que pasó a otra malla de la misma carrera empieza con lo que ese docente escribió antes, si el nombre de la materia es el mismo.

## Diseño

- Para saber qué cambió entre el formulario con que se respondió y el nuevo hace falta el anterior, que hoy se sobrescribe: `convocatorias_universidad.formulario_proceso` guarda el formulario con que se responde en ese proceso (se fija al abrir, reanudar y reabrir). Es una columna, no estaba en lo conversado: se informa al usuario antes de llevarlo a producción.
- `versiones_silabo.formulario` solo se llena cuando el formulario cambió después de guardar la versión; vacío significa «el del proceso».
- Un sílabo que se elimina deja su versión con `silabo_id` vacío; el paralelo, el proceso y la persona siguen identificándola.

## Tasks

- [x] T1 (S2–S5) — web: copia local (`unsavedAnswers.ts`), reintento, salidas (`pendingWork.ts`) y mensajes.
- [x] T2 (S11) — web: deshacer (`toast.undo`).
- [ ] T3 (S6, S8) — base y API de versiones.
- [ ] T4 (S9, S10) — formulario: correspondencias y confirmación.
- [ ] T5 (S12) — otra malla.
- [ ] T6 (S7, S8, S10) — web: ventana, lista de paralelos dejados y confirmación.
- [ ] T7 — ayuda, guías, reglas, documento técnico, ensayo en copia y revisión independiente.

## Log

- L1 (2026-12-25) — Comprobado antes de cambiar: salir con «Atrás» antes de 0,7 s no guarda nada; tras un fallo de red no hay reintento ni copia; con un 403 el aviso siempre dice «en pausa» y no que faltó guardar; con el formulario real, eliminar y recrear una pregunta, cambiar el texto de una opción o pasar entre párrafo y lista borra la respuesta.
