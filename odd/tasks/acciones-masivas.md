# Acciones masivas

Hacer la misma acción sobre varios registros a la vez, con las casillas a la vista solo cuando se piden. El usuario va diciendo dónde; se empieza por descargar los sílabos aprobados. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-22): «ahora quiero acciones masivas, yo te digo donde y ahí me vas entendiendo, primero de los sílabos aprobados tanto docente, coordinador y docente pueden descargarlo, se generará un zip, podrá seleccionar algunos o sino de todos».
  - S1.1 Supuesto: el segundo «docente» es Biblioteca. Los tres roles descargan.
  - S1.2 Sale en las seis listas donde aparecen aprobados: Docente (Mis sílabos, Historial de la carrera), Coordinación (Seguimiento, Historial del período) y Biblioteca (cola e Historial).
  - S1.3 Solo se marcan los aprobados. «Todos» son todos los aprobados de la lista con sus filtros, también los de otras páginas.
  - S1.4 Se descarga el PDF firmado ya guardado, nunca uno armado al momento. Los que todavía no lo tienen se dejan fuera y se dice cuántos.
  - S1.5 El permiso se revisa en el servidor por cada sílabo con la misma regla que verlo (`mayView`); si uno no se puede ver, no se descarga nada.
  - S1.6 Hasta 200 por descarga (`SYLLABUS_ARCHIVE_LIMIT`); con más, se pide filtrar.
- S2 — Pedido (2026-12-22): «me gustaría un botón de específicamente, por ejemplo acá deshacerme de las casillas y que se activen con un botón», con capturas de «Materias y asignaciones» y el sitio a la derecha de «Filtros».
  - S2.1 «Seleccionar» va a la derecha de «Filtros». Al pulsarlo salen las casillas y el botón pasa a «Cancelar», que las quita y olvida lo marcado.
  - S2.2 Mientras se selecciona, pulsar la fila o la tarjeta la marca en vez de abrirla.
  - S2.3 Al terminar la acción se sale de la selección.
  - S2.4 El mismo botón sirve en «Materias y asignaciones» y en las seis listas de S1.2.

## Tasks

- [x] T1 (S2) — en línea: botón común y «Materias y asignaciones».
- [x] T2 (S1.3–S1.6) — en línea: API, ZIP y total de aprobados por lista.
- [x] T3 (S1, S2) — en línea: las seis listas.
- [x] T4 — en línea: reglas, guías de pantalla y documento técnico.

## Log

- L1 (2026-12-22) — Pedido original en S1 y S2.
- L2 (2026-12-22) — T1 a T4 hechas. Un ZIP con los dos sílabos aprobados de la base local (solo lectura) salió bien para Coordinación, Biblioteca y Docente: 2 PDF, 374 KB. «Todos» usa `approved` de cada lista (hasta 200 identificadores y el total). En el ZIP hay carpetas por período o carrera solo si hay varios. Se quitó «Quitar selección» de la barra de materias: lo hace «Cancelar». «Columnas» ya no cuenta la columna de casillas, así que una columna oculta no cambia al entrar o salir. Falta: que el usuario lo mire en pantalla y diga la siguiente acción masiva.
