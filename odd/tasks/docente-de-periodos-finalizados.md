# De quién es un sílabo cuando el periodo ya terminó

Los paralelos y sus docentes no se guardan por periodo, así que un sílabo antiguo cambiaba de dueño al reasignar el paralelo. Rama: main. Pruebas: vitest (`apps/api`) y ensayo en una copia de la base de producción.

## Specs

- S1 — Un sílabo de un proceso finalizado es del docente que lo tenía al finalizar, aunque después cambie o se quite el docente del paralelo: sigue en su lista y en su historial, con su nombre. («ok me gusta», sobre la columna `docente_cierre_id`.)
- S2 — El docente nuevo no ve ni puede abrir los sílabos anteriores.
- S3 — Con el proceso abierto todo sigue igual: el sílabo pasa al docente nuevo. Al reabrir un proceso también.
- S4 — Los historiales muestran el nombre que la carrera y la facultad tenían al finalizar. («arregla los detalles menores en conjunto».)
- S5 — Las fechas de un periodo con el proceso finalizado no se pueden cambiar.
- S6 — Los procesos ya finalizados quedan con esos datos (migración).
- Fuera: un sílabo antiguo sin aprobar se sigue imprimiendo con el Word actual (S2 de `cambios-de-plantilla.md`).

## Tasks

- [x] T1 (S1, S2, S3, S6) — Columna, vista y migración `20261225170000_docente_cierre_silabo`; guardar al finalizar y borrar al reabrir. Ruta: en línea.
- [x] T2 (S4) — Nombres al finalizar en los historiales de Docente, Coordinación y Biblioteca. Ruta: en línea.
- [x] T3 (S5) — Rechazar el cambio de fechas en la API (la interfaz no lo ofrece). Ruta: en línea.
- [x] T4 (S6) — Producción: respaldo, ensayo y migración antes del push, con autorización del usuario.

## Log

- L1 (2026-12-25) — «es correcto que esté ligado todo al periodo, cómo lo ves?» y «revisa todos los casos porfa, debemos pulir todo eso». Casos probados en una copia de producción, deshaciendo cada uno. Fallaba el cambio de docente: antes de abrir el periodo nuevo, el docente anterior perdía todos sus sílabos y al nuevo le salían como suyos; después, el anterior perdía los no enviados y el nuevo podía abrirlos. Bien: renombrar materia o paralelo, y borrar materia, paralelo o usuario con sílabos (lo impiden el sistema o la base).
- L2 (2026-12-25) — Con el cambio, los mismos casos en una copia nueva: cada sílabo se queda con su docente; reabrir, cambiar de docente y finalizar otra vez guarda al nuevo; finalizar sin docente no se lo asigna a quien llegue después; renombrar carrera y facultad no cambia el historial. Los 5 sílabos de producción quedan con su docente actual y las mismas respuestas.
- L3 (2026-12-25) — Revisión independiente: sin bloqueos. Corregido: al finalizar se bloquean primero las convocatorias (un paralelo que se esté creando ya no queda con un sílabo cerrado sin docente) y la migración bloquea primero la vista, con límite de espera. A tener en cuenta: no finalizar ni reabrir procesos entre la migración y el despliegue; y un proceso que se finalizó solo al terminar el periodo no se puede reabrir, porque sus fechas ya no cambian (la interfaz tampoco lo permitía). Ensayo repetido con `prisma migrate deploy` en una copia nueva.
- L4 (2026-12-25) — «ok hazlo»: migración aplicada en producción con `prisma migrate deploy` (respaldo previo `~/respaldos/silabos/produccion-20261225-0857-antes-docente-cierre.dump`). Los 5 sílabos quedaron con su docente y las mismas respuestas; el push va después.
