# Historial único

Que «Historial» se vea igual en Docente, Coordinación y Biblioteca. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-24), textual: «lo de historial tengo que mejorarlo para TODOS, porque deben verse igual».
- S2 — Columnas propuestas y aceptadas con «si, la misma tabla» (2026-12-25): Período, Asignatura, Paralelo, Carrera, Docente y Estado. Cada rol omite la que siempre se repite: docente para el Docente, carrera para Coordinación.
- S3 — Entrada, textual (2026-12-25): «todos los roles verán primero como cards con el nombre del periodo». Una tarjeta por período en los tres roles; al pulsarla sale su tabla, sin la columna «Período», que se repetiría. Reemplaza el supuesto de mostrar la tabla al entrar.
- S5 — Textual (2026-12-25): «primero la card está muy simple, luego me parece que para biblioteca y docente cuando le den clic en un periodo debe salirle otra card por facultad así mismo cuando entran a esa sería la carrera, no creo que una card, algnua otra cosa, ayúdame pensando ahí, porque sería muchos clics para ir a una carrera». Propuesta aceptada para probar («ok veamos si me gusta»): la tarjeta lleva ícono, fechas y cantidades; en Biblioteca, el período muestra todas las carreras agrupadas por facultad, en filas; el Docente va directo a su tabla, con un título por carrera si dicta en varias.
- S6 — Sobre S5, textual (2026-12-25): «No me gusta, mejor veamos como mejorarlo, como dije, que se vea una jerarquia facultad -> carrera -> asignatura» y «crea en test ejemplos mejor dame 4 variantes». Se probaron en una página local árbol con tabla, tres columnas, tabla que se despliega y tarjetas de facultad. Elección: «La D»: una tarjeta por facultad con sus carreras dentro y, al pulsar una carrera, su tabla. Reemplaza las filas agrupadas de S5 y los títulos por carrera del Docente.
- S7 — Textual (2026-12-25): «Quita de biblioteca ese filtro», sobre «Filtros» («Toda la biblioteca» / «Solo mis revisiones»). El historial de Biblioteca queda solo con el buscador, como los otros dos roles.
- S8 — Textual (2026-12-25): «Esto quita», sobre la línea «período › facultad» bajo el nombre de la carrera. Sale en Biblioteca y en Docente.
- S9 — Textual (2026-12-25): «toca poner Sílabos de», sobre el título de la tabla de una carrera: «Sílabos de Software».
- S10 — Textual (2026-12-25): «toca poner aca académico», sobre «Volver a los períodos» y «Período SEPTIEMBRE-MAYO 2026-2027».
- S11 — Textual (2026-12-25): «ok, entonces cambiemos todo sin tilde»: «periodo» en todo el sistema, no solo en el historial. El documento del sílabo conserva la grafía de su plantilla oficial.
- S4 (supuesto) — «Docente» es quien envió el sílabo: el de Biblioteca mostraba a quien dicta hoy el paralelo, que puede ser otra persona.

## Tasks

- [x] T1 (S2, S4) — API: mismos datos y orden en los tres historiales; una sola ruta para el Docente.
- [x] T2 (S1–S3) — web: `SyllabusHistoryTable` y las tres pantallas.
- [x] T3 — redirección, guías, ayuda, reglas y documento técnico.
- [x] T4 (S5) — tarjeta con fechas y cantidades, carreras por facultad y filtro por carrera.
- [x] T5 (S6) — tarjetas de facultad con sus carreras, en Biblioteca y para el docente que dicta en varias.

## Log

- L1 (2026-12-25) — Salen de la tabla «Código», «Aprobado», «Ver PDF», «Firmado por» y «Mi revisión»; el PDF se abre y se descarga desde el sílabo. Biblioteca conserva el filtro «Solo mis revisiones».
- L2 (2026-12-25) — Comprobado con las consultas reales de la base local, dentro de una transacción con un proceso posterior que se deshizo: 11 sílabos en Coordinación y Biblioteca y 3 en el docente. A 1440 px no se desborda en ningún rol.
- L3 (2026-12-25) — S3 hecho y comprobado con los datos reales de la base local en los tres roles. `GET /library/history` cuenta los sílabos de cada período. El docente también ve «Volver al historial» si llegó desde ahí.
- L4 (2026-12-25) — S5 hecho. Las consultas se probaron con la base local, que tiene una sola carrera; el caso de varias carreras se vio en el navegador con datos simulados. Biblioteca pierde en «Historial» el filtro «Facultad», que ahora es la agrupación.
- L5 (2026-12-25) — S6 hecho. La página con las cuatro propuestas se borró sin subirla.
- L6 (2026-12-25) — «no veo nada», en el historial del docente con una sola carrera: el atajo que saltaba las tarjetas se quitó. En Biblioteca y Docente las tarjetas de facultad salen siempre.
- L7 (2026-12-25) — S7 hecho: el filtro sale de las tarjetas y de la tabla, y `GET /library/history` ya no acepta `mine`. En celular, la tabla conserva «Ordenar por», como en los otros roles.
- L8 (2026-12-25) — S8 hecho: `HistoryTrail` se borró.
- L9 (2026-12-25) — S9 hecho en Biblioteca y en Docente.
- L10 (2026-12-25) — S10 hecho en los tres roles.
- L11 (2026-12-25) — S11 hecho en pantallas, mensajes de la API, ayuda y guías. No se tocaron `officialTemplate.json`, los documentos generados ni las migraciones ya aplicadas.
