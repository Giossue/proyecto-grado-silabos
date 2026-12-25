# Historial único

Que «Historial» se vea igual en Docente, Coordinación y Biblioteca. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-24), textual: «lo de historial tengo que mejorarlo para TODOS, porque deben verse igual».
- S2 — Columnas propuestas y aceptadas con «si, la misma tabla» (2026-12-25): Período, Asignatura, Paralelo, Carrera, Docente y Estado. Cada rol omite la que siempre se repite: docente para el Docente, carrera para Coordinación.
- S3 — Entrada, textual (2026-12-25): «todos los roles verán primero como cards con el nombre del periodo». Una tarjeta por período en los tres roles; al pulsarla sale su tabla, sin la columna «Período», que se repetiría. Reemplaza el supuesto de mostrar la tabla al entrar.
- S4 (supuesto) — «Docente» es quien envió el sílabo: el de Biblioteca mostraba a quien dicta hoy el paralelo, que puede ser otra persona.

## Tasks

- [x] T1 (S2, S4) — API: mismos datos y orden en los tres historiales; una sola ruta para el Docente.
- [x] T2 (S1–S3) — web: `SyllabusHistoryTable` y las tres pantallas.
- [x] T3 — redirección, guías, ayuda, reglas y documento técnico.

## Log

- L1 (2026-12-25) — Salen de la tabla «Código», «Aprobado», «Ver PDF», «Firmado por» y «Mi revisión»; el PDF se abre y se descarga desde el sílabo. Biblioteca conserva el filtro «Solo mis revisiones».
- L2 (2026-12-25) — Comprobado con las consultas reales de la base local, dentro de una transacción con un proceso posterior que se deshizo: 11 sílabos en Coordinación y Biblioteca y 3 en el docente. A 1440 px no se desborda en ningún rol.
- L3 (2026-12-25) — S3 hecho y comprobado con los datos reales de la base local en los tres roles. `GET /library/history` cuenta los sílabos de cada período. El docente también ve «Volver al historial» si llegó desde ahí.
