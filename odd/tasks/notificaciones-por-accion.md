# Notificaciones por acción

Menos títulos distintos en las notificaciones, avisos que antes no llegaban a nadie y un resumen diario más general. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-25), textual: «crees que se pueda resumir las notificaciones? para qué podamos agregar con lo que no le llega a nadie, para no tener un montón de notificaciones diferentes».
- S2 — Correos, textual (2026-12-25): «lo de los correos si dejalos como está, pero aparte, creo que lo mejoremos, o sea, si hay notificaciones nuevas sin leer, entonces en el resumen pongamos algo más general, en vez de solo los sílabos».
- S3 — Propuesta aceptada con «sí, hazlo así como dices» (2026-12-25): 7 títulos en lugar de 16. El título dice qué hacer y el mensaje, de qué sílabo y por qué.

| Título | Quién lo recibe | Cuándo |
|---|---|---|
| Sílabo por elaborar | Docente | se abre el proceso, se le asigna un paralelo o su sílabo empieza de nuevo |
| Sílabo por corregir | Docente | corrección solicitada, o vuelve a borrador por la malla o la plantilla |
| Sílabo por firmar | Docente | falta su firma final |
| Sílabo aprobado | Docente | terminó todo el proceso |
| Sílabo por revisar | Coordinación, Biblioteca | un sílabo espera su revisión |
| Proceso de sílabos | Docente, Coordinación, Biblioteca | se reanuda o elimina el proceso; al docente, también si se amplía el plazo, se elimina un sílabo suyo o deja un paralelo |
| PDF no generado | Administración | falla la generación del PDF |

- S4 — Resumen diario: un solo correo con «Tiene N notificaciones nuevas sin leer.» y «Tiene N sílabos pendientes.»; sale solo la línea que aplica. También se envía si solo hay notificaciones nuevas. Invitación y contraseña no cambian.
- S5 (supuesto) — «Nuevas» son las recibidas desde el último resumen que salió. Así una notificación que nadie abre no repite el correo cada día, y ninguna se pierde si se cambia la hora o un día no se envía.
- S7 — Aviso al docente que deja un paralelo, aprobado con «Sí agregalo» (2026-12-25): perdía su borrador sin enterarse.
- S6 (supuesto) — Las notificaciones ya guardadas conservan su título.

## Tasks

- [x] T1 (S1, S3) — textos únicos en `workflowMessages.ts` y todos los avisos guardados dentro del sistema.
- [x] T2 (S3) — sale «Sílabo devuelto a borrador» para Coordinación y Biblioteca: lo reciben otra vez cuando el docente lo reenvía.
- [x] T3 (S2, S4, S5) — resumen diario con cantidades.
- [x] T4 — ayuda, guía, «Avisos por correo» y documento técnico.

## Log

- L1 (2026-12-25) — Al cambiar el docente de un paralelo no se enteraba nadie; ahora el docente nuevo recibe «Sílabo por elaborar».
- L2 (2026-12-25) — Los avisos y el resumen se probaron sobre una copia de producción, con todo deshecho al final: textos y cantidades correctos.
- L3 (2026-12-25) — Una revisión independiente encontró, y se corrigió: avisos que quedaban sin efecto al volver un sílabo a borrador, al eliminar el proceso o un paralelo (se borran con ellos); el correo contaba avisos de otros periodos que el sistema no muestra (ahora usan el mismo criterio, `currentNotice`); el resumen podía saltarse avisos si cambiaba la hora; los sílabos creados al reanudar o reabrir no se anunciaban; varios sílabos asignados a la vez van en un solo aviso; el aviso de reanudación es uno por docente y solo si tiene sílabos sin aprobar.
- L4 (2026-12-25) — El ensayo sobre la copia mostró que la base impide borrar notificaciones sin `app.reinicio_institucional`: se activa solo para ese borrado.
- L5 (2026-12-25) — Queda como estaba: al reabrir un proceso en el que cambiaron a la vez la plantilla y el docente, el docente nuevo recibe dos avisos del mismo sílabo; el último es el correcto.
- L6 (2026-12-25) — S7 hecho: «El paralelo pasó a otro docente; se eliminó su sílabo.» al cambiarlo (también si el cambio se aplica al reabrir) y «El paralelo ya no está a su cargo.» si queda sin docente. Sin sílabo en curso no se avisa.
