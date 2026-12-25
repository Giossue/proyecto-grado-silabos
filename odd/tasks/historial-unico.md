# Historial único

Que «Historial» se vea igual en Docente, Coordinación y Biblioteca. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-24), textual: «lo de historial tengo que mejorarlo para TODOS, porque deben verse igual».
- S2 — Columnas propuestas y aceptadas con «si, la misma tabla» (2026-12-25): Período, Asignatura, Paralelo, Carrera, Docente y Estado. Cada rol omite la que siempre se repite: docente para el Docente, carrera para Coordinación.
- S3 (supuesto) — Para que las tres pantallas sean iguales, la tabla se ve al entrar: se quitan las tarjetas por período de Coordinación y la lista de carreras del Docente; el período y la carrera pasan a «Filtros».
- S4 (supuesto) — «Docente» es quien envió el sílabo: el de Biblioteca mostraba a quien dicta hoy el paralelo, que puede ser otra persona.

## Tasks

- [x] T1 (S2, S4) — API: mismos datos y orden en los tres historiales; una sola ruta para el Docente.
- [x] T2 (S1–S3) — web: `SyllabusHistoryTable` y las tres pantallas.
- [x] T3 — redirección, guías, ayuda, reglas y documento técnico.

## Log

- L1 (2026-12-25) — Salen de la tabla «Código», «Aprobado», «Ver PDF», «Firmado por» y «Mi revisión»; el PDF se abre y se descarga desde el sílabo. Biblioteca conserva el filtro «Solo mis revisiones».
- L2 (2026-12-25) — Comprobado con las consultas reales de la base local, dentro de una transacción con un proceso posterior que se deshizo: 11 sílabos en Coordinación y Biblioteca y 3 en el docente. A 1440 px no se desborda en ningún rol.
