# Avisos cuando la plantilla deja grupos del banco sin campos

Si Administración cambia el formulario y un grupo del banco de opciones pierde campos, que se note dentro de la app, sin correos ni notificaciones. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pregunta (2026-12-15, textual): «con eso crees que sea mejor quitarlo que sea por pregunta, imagina que se cambia el formulario, el coordinador ni se entera, que haríamos ahi, me dijeron que evitemos notificar por correo ni nada, entonces? quitamos por pregunta o qué?? Entonces pondríamos un panel o qué?? o lo dejamos». Respuesta a las opciones: «2» (dejar el banco por pregunta y avisar dentro de la app a Administración y a Coordinación).
- S2 — Administración: al guardar el formulario (solo o con el Word), si algún campo que usan grupos del banco deja de existir o deja de ser de escribir, el servidor responde 409 con la lista (campo, cuántos grupos, cuántas carreras) y no guarda; la pantalla pregunta y, si confirma, guarda con `confirm_option_bank`.
- S3 — Coordinación: el banco marca cada grupo que perdió campos o materias (los ids guardados que ya no están en la plantilla o en las mallas vigentes) y muestra un aviso arriba. Al guardarlo con «Editar» la marca se va.
- S4 — Un grupo que tenía solo materias y las perdió todas no pasa a «Todas las materias»: se muestra como «Ninguna materia» y al editarlo pide elegir.
- S5 — Sin cambios en la lista de «Pendientes»: hay una decisión registrada de que el proyecto de carrera no es un paso.

## Tasks

- [x] T1 (S2) — Servidor: impacto en el banco y confirmación en los dos guardados; pruebas.
- [x] T2 (S3, S4) — Servidor y web del banco: conteos de lo perdido, aviso y marcas; pruebas.
- [x] T3 (S2) — Web del constructor: diálogo de confirmación; pruebas.
- [x] T4 — Ayuda si cambia, `temp/sistema.md`, prueba.

## Log

- L1 (2026-12-15) — Pregunta y respuesta: ver S1. Corrección mía: sí se puede saber cuando un grupo pierde uno de varios campos, porque la base guarda los ids y solo se ocultan al leer.
- L2 (2026-12-15) — Hecho con pruebas: servidor (`optionBankImpact.test.ts`, `optionBank.test.ts`), banco (`OptionBankPanel.test.tsx`) y constructor (`AdminTemplatePage.test.tsx`). La consulta de usos se probó contra la base local dentro de una transacción que se deshizo. La ayuda de las pantallas no cambia.
