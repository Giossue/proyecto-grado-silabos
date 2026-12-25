# Roles combinables

Que una misma persona pueda tener cualquier combinación de roles. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-25), textual: «actualmente creo que hay como una regla media rara de que un admin no puede ser coordinador y bibliotecario o que bibliotecario no puede ser los otro roles creo no? si es así quitemos eso».
- S2 — Se quitan las tres reglas: Administrador exclusivo (servidor y trigger de la base), Administración y Biblioteca incompatibles con Docente y Coordinador, y el bloqueo de agregar como docente a quien es de Administración o Biblioteca.
- S3 (supuesto) — Administración puede agregarse y quitarse roles en su propia cuenta: con un solo administrador, sin esto S1 no serviría. No puede quitarse el rol de Administrador ni deshabilitarse, así siempre queda uno.
- S4 — No cambia: cada carrera tiene una sola coordinación activa, y los permisos dependen del rol con el que se trabaja.

## Tasks

- [x] T1 (S2, S3) — API y migración `20261225120000_roles_combinables`.
- [x] T2 (S2, S3) — web: roles que se ofrecen y edición de la propia cuenta.
- [x] T3 — aplicar la migración en producción antes de subir el código.

## Log

- L1 (2026-12-25) — Coordinación no puede cambiar nombre, cédula ni correo de un docente, así que agregar a un administrador como docente no le da poder sobre esa cuenta.
- L2 (2026-12-25) — Revisión independiente: sin escalada de permisos y la migración se puede aplicar antes que el código. Corregido lo que encontró: quien desactiva una carrera en la que también es docente conserva su sesión, y dos administradores que se quitan el rol a la vez no dejan el sistema sin ninguno.
- L3 (2026-12-25) — La tesis (descripción del Administrador y caso CP-03) y los dos manuales todavía dicen que el rol Administrador es exclusivo; no se tocaron.
- L4 (2026-12-25) — T3 hecho, con respaldo previo y ensayo sobre una copia. Se aplicó sola, porque `20261222180000_sin_extension_vector` sigue aplazada en producción.
