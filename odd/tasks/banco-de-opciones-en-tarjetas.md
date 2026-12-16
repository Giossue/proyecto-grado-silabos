# Banco de opciones en tarjetas

El banco de opciones del proyecto de carrera pasa de tabla a tarjetas por grupo, con una ventana en dos pasos (grupo y después dónde aparece) y una casilla por opción. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-15, textual): «Quisiera mejorar esto, o sea si está fácil como se ve, pero si podemos hacer más atractivo y más intuitivo sería mejor. Pensaba que se puedan crear primero como grupos y ahi seleccionaba en que partes se puede utilizar, para que así usemos cards en vez de una tabla en las opciones y que se pueda editar con un solo botón varios».
- S2 — Respuestas (2026-12-15): «Todas las opciones juntas»; «Dos pasos en la ventana (Recomendado)»; «Rejilla, nombre obligatorio (Recomendado)».
- S3 — Tarjetas en rejilla (una columna en celular, dos o tres en pantalla ancha), con buscador arriba y sin tabla. Cada tarjeta lleva solo el nombre del grupo, cuántas opciones tiene y un botón «Editar» (L3). Excepción a la regla «sin rejillas» de `.claude/rules/interfaz.md`, pedida por el usuario.
- S4 — «Nuevo grupo» y «Editar» abren la misma ventana en dos pasos: 1) nombre y opciones, «Siguiente»; 2) «¿Dónde aparece?», «Atrás» y «Guardar». Supuesto (L3): «Eliminar grupo» pasa al paso 1 de la ventana de edición, con su confirmación.
- S5 — Las opciones van una por casilla (L4): Enter o «Agregar otra opción» agrega otra, «Quitar opción N» la quita, pegar una lista la separa en casillas; vacías y repetidas se quitan al guardar.
- S6 — El nombre del grupo es obligatorio al crear y al editar, también en el servidor («Escriba el nombre del grupo.»). Supuesto: los grupos viejos sin nombre siguen mostrándose con su primera opción; al editarlos, el paso 1 pide el nombre.

## Tasks

- [x] T1 (S6) — Servidor: nombre obligatorio y su prueba. En línea.
- [x] T2 (S3–S7) — Web: tarjetas, ventana en dos pasos, esqueleto, guía y ayuda, pruebas (unitarias y e2e actualizada, sin correr). En línea.
- [x] T4 (S3, S4) — Tarjeta solo con nombre, conteo y «Editar»; eliminar dentro de la ventana. En línea.
- [x] T5 (S5) — Volver a una casilla por opción en el paso 1, con Enter para agregar. En línea.
- [x] T3 — Documentación (`temp/sistema.md`, regla de interfaz) y prueba en pantalla.

## Log

- L1 (2026-12-15) — Pedido original: ver S1. Respuestas: ver S2.
- L2 (2026-12-15) — En pantalla (Coordinador, 1440 px): con tres columnas «Eliminar» bajaba de renglón y el recorte de líneas quitaba las viñetas; se pasó a dos columnas hasta 2xl y el recorte va en un `span`. Creado, visto y borrado un grupo de prueba con el proceso en pausa. `pnpm test:cambios`: API 829 y web 142 en verde. La prueba de la ayuda prohibía «grupo» y «nombre» (decisión vieja, nombre opcional); se quitó esa condición.
- L3 (2026-12-15) — Corrección del usuario (textual): «Nop, las tarjetas no me gustan, quedan mal. quita las opciones donde aparece el boton de opciones, el boton de donde aparece, el botón de eliminar y pon un botón de editar». La tarjeta queda con nombre, conteo y «Editar»; «Eliminar grupo» va en la ventana de edición.
- L4 (2026-12-15) — Corrección del usuario (textual): «mejor hazlo por entrada creo yo, o sea no un bloque de texto de una». Vuelve la lista de casillas de antes, con Enter para agregar la siguiente; S7 deja de aplicar porque cada opción tiene su casilla.
