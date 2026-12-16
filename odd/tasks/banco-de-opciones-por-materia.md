# Banco de opciones por materia

Cada grupo del banco de opciones puede ser para todas las materias, para ciclos o para materias elegidas. El docente solo ve los grupos de la materia de su sílabo. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pregunta y pedido (2026-12-15, textual): «Una duda, se configura por materia? o sea segun los documento en temp referencias, cómo se organiza? para ver la mejora manera» → tras la propuesta: «ok, hagamoslo».
- S2 — Evidencia (`temp/referencias/documentos-carrera`): la guía de habilidades blandas reparte las habilidades por unidad curricular y ciclo; el Excel «TIC, TAC, IA, Bibliografía» va materia por materia; el proyecto de carrera es de toda la carrera.
- S3 — Datos (aprobado por el usuario, 2026-12-15: «Sí, las dos columnas (Recomendado)»): `opciones_banco_carrera` gana `ciclos_opcion` (arreglo jsonb de ciclos) y `asignaturas_opcion` (arreglo jsonb de ids de asignatura). Las dos vacías = todas las materias (los grupos existentes quedan así).
- S4 — Regla: un grupo se muestra a un sílabo si es para todas, si el ciclo de su materia está marcado o si su materia fue elegida. Los ciclos valen para todas las mallas; las materias se eligen de las mallas vigentes. Una materia que ya no está se quita sola al leer (como los campos).
- S5 — Pantalla: la ventana del grupo gana un paso «¿Para qué materias?» («Todas las materias» o «Solo algunas»: un recuadro por ciclo con la casilla «Todo el ciclo» y sus materias). El paso 1 y 2 no cambian. Supuestos: la tarjeta y la revisión de la propuesta muestran el alcance en una frase corta («Ciclo 1 y 1 materia»); si el servidor rechaza un dato de otro paso, la ventana vuelve a ese paso.
- S6 — Docente: el detalle del sílabo (`option_bank`) y el asistente del docente reciben solo los grupos de la materia del sílabo.
- S7 — «Proponer con IA» recibe las materias con su ciclo y puede proponer ciclos o materias por grupo; la revisión los muestra y los guarda.

## Tasks

- [x] T1 (S3, S4, S6) — Migración, almacén, validación, rutas y lectura del docente; pruebas.
- [x] T2 (S5) — Ventana del grupo con el paso de materias; pruebas.
- [x] T3 (S7) — IA: prompt, herramienta, limpieza y revisión; pruebas.
- [x] T4 — Ayuda, guía, `temp/sistema.md`, prueba con la app en local (por la API, porque el usuario estaba usando los navegadores).

## Log

- L1 (2026-12-15) — Pedido: ver S1. Base aprobada: ver S3.
- L2 (2026-12-15) — Prueba en local: el banco devuelve 43 materias de 8 ciclos; un grupo con ciclo 1 se guarda y un ciclo 99 da 422 `cycles`. El docente de Cálculo I (ciclo 1) ve el grupo con ciclo 1 y deja de verlo al pasarlo al ciclo 2. Grupo de prueba borrado. Hecho por la API con la sesión de cada navegador, sin navegar sus pestañas, porque el usuario los estaba usando. Pendiente al subir: aplicar en producción la migración `20261215140000`.
- L3 (2026-12-15) — El usuario pidió quitar la IA del banco («Mira, mejor quitemos lo de la IA»): S7 y T3 ya no aplican. Se borraron el botón, las rutas `coordination/option-bank/proposals`, el trabajo `ProposeOptionBankJob` y la migración `20261215120000` (`sesiones_ia.carrera_id`), que no se había subido ni aplicado en producción; en local se deshizo a mano.
