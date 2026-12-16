# Banco de opciones en tarjetas

El banco de opciones del proyecto de carrera pasa de tabla a tarjetas por grupo, con una ventana en dos pasos (grupo y después dónde aparece) y las opciones en un solo cuadro. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-15, textual): «Quisiera mejorar esto, o sea si está fácil como se ve, pero si podemos hacer más atractivo y más intuitivo sería mejor. Pensaba que se puedan crear primero como grupos y ahi seleccionaba en que partes se puede utilizar, para que así usemos cards en vez de una tabla en las opciones y que se pueda editar con un solo botón varios».
- S2 — Respuestas (2026-12-15): «Todas las opciones juntas»; «Dos pasos en la ventana (Recomendado)»; «Rejilla, nombre obligatorio (Recomendado)».
- S3 — Tarjetas en rejilla (una columna en celular, dos en pantalla ancha y tres en las muy anchas), con buscador arriba y sin tabla. Cada tarjeta: nombre del grupo, cuántas opciones lleva, las primeras opciones, dónde aparece (o el aviso de que el docente no las ve) y los botones «Opciones», «Dónde aparece» y «Eliminar». Excepción a la regla «sin rejillas» de `.claude/rules/interfaz.md`, pedida por el usuario.
- S4 — «Nuevo grupo» abre una ventana en dos pasos: 1) nombre y opciones, «Siguiente»; 2) «¿Dónde aparece?», «Atrás» y «Guardar». «Opciones» de la tarjeta abre solo el paso 1 y «Dónde aparece» solo el paso 2, cada uno con «Guardar».
- S5 — Las opciones se escriben en un solo cuadro, una por línea (vacías y repetidas se quitan), con el conteo debajo.
- S6 — El nombre del grupo es obligatorio al crear y al editar, también en el servidor («Escriba el nombre del grupo.»). Supuesto: los grupos viejos sin nombre siguen mostrándose con su primera opción; si se les cambia «Dónde aparece», la ventana empieza por el paso 1 para pedir el nombre.
- S7 — Supuesto: una opción guardada que tenga saltos de línea se muestra en el cuadro con espacios en vez de saltos, para que siga siendo una sola opción al guardar.

## Tasks

- [x] T1 (S6) — Servidor: nombre obligatorio y su prueba. En línea.
- [x] T2 (S3–S7) — Web: tarjetas, ventana en dos pasos, esqueleto, guía y ayuda, pruebas (unitarias y e2e actualizada, sin correr). En línea.
- [x] T3 — Documentación (`temp/sistema.md`, regla de interfaz) y prueba en pantalla.

## Log

- L1 (2026-12-15) — Pedido original: ver S1. Respuestas: ver S2.
- L2 (2026-12-15) — En pantalla (Coordinador, 1440 px): con tres columnas «Eliminar» bajaba de renglón y el recorte de líneas quitaba las viñetas; se pasó a dos columnas hasta 2xl y el recorte va en un `span`. Creado, visto y borrado un grupo de prueba con el proceso en pausa. `pnpm test:cambios`: API 829 y web 142 en verde. La prueba de la ayuda prohibía «grupo» y «nombre» (decisión vieja, nombre opcional); se quitó esa condición.
