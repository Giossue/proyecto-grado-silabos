# Pruebas E2E desde cero

Borrar los datos locales salvo los usuarios, recrearlos desde la interfaz como cada rol y comprobar que las pantallas relacionadas no tengan errores. Rama: main. Pruebas: navegadores por rol, vitest y `test:e2e`.

## Specs

- S1 — «Haz pruebas E2E en todo, borra todo, solo deja los usuarios y ahi crea desde cero y mira que no haya errores en otras paginas que se relacionan, por si acaso» (2026-12-17).
- S2 — Se conservan la plantilla del sílabo (formulario y Word) y los ajustes del sistema. Elegido por el usuario el 2026-12-17.
- S3 — Todo en local, con respaldo antes de borrar. Cada error encontrado se corrige con su prueba y se anota aquí.

## Tasks

- [x] T1 (S2–S3) — respaldo y borrado.
- [x] T2 — Administración: facultad con logo, carrera, coordinación, docentes, periodo.
- [x] T3 — Coordinación: malla, materias, requisitos, paralelos, proyecto de carrera, documentos de apoyo.
- [x] T4 — Proceso de sílabos: docente llena y envía, Coordinación corrige y aprueba, Biblioteca firma, docente firma, descargas.
- [x] T5 — Recorrido de todas las pantallas por rol: consola, respuestas 4xx/5xx y registros del servidor.
- [x] T6 — Suite `pnpm test:e2e`: 79 de 79 (tres corridas seguidas), sobre una copia de la base con los datos de antes de borrar.

## Log

- L1 (2026-12-17) — pedido (S1).
- L2 (2026-12-17) — respaldo en `temp/respaldos/silabos_ueb-2026-12-17-antes-de-borrar.dump` (`pg_restore --clean --if-exists` lo devuelve). Borrado en una transacción con `set local app.reinicio_institucional = 'on'`, el permiso que la app usa al eliminar un proceso. Quedan 8 usuarios, los roles de Administración y Biblioteca, ajustes, plantilla y su Word. Los objetos de S3 no se borraron.
- L3 (2026-12-17) — recorrido a mano con un navegador por rol: Administración (facultad con logo, carrera, coordinación, periodo, abrir, pausar, reanudar, prorrogar dos veces, finalizar, reabrir, cuentas), Coordinación (malla por Excel y a mano, docentes, paralelos, banco de opciones, documentos de apoyo, revisión, corrección, firma), docente (12 secciones, Koha, asistente, envío, corrección, firma final) y Biblioteca (revisión, devolución, firma). El PDF final sale con las tres firmas. Todas las pantallas de los cuatro roles cargan sin errores de consola ni respuestas 4xx/5xx esperadas.
- L4 (2026-12-17) — `pnpm test:e2e` no corría: la suite estaba escrita para la interfaz y los datos de antes (rutas `/coordinacion/revisiones`, `/admin/estructura-academica`, pestañas, diálogos que hoy son paneles, filtros dentro de «Filtros», tablas «Tabla N», aviso de nombre al firmar). Se actualizó y se corre contra una copia de la base (`silabos_e2e`, restaurada del respaldo) con otro Redis y otros puertos (3800 y 8800), para no tocar la base ni el servidor de desarrollo. Para que los datos sirvan, en la copia: dos docentes pasan a `docente2@` y `docente3@`, Coordinación también es docente, el proceso está abierto y `docente2` no tiene paralelos.

## Hallazgos

Corregidos, cada uno con su prueba:

- H1 (`5844a381`) — el lector de pantalla anunciaba «(done)» en los pasos cumplidos de «Pendientes».
- H2 (`ae00bbb2`) — el botón de accesibilidad tapaba «Enviar» del panel del asistente.
- H3 (`910c2f11`) — el formulario dejaba avanzar en el punto 9 sin elegir nivel y el envío lo rechazaba.
- H4 (`dc33f28a`) — con todos sus sílabos aprobados, el docente veía que no había un proceso abierto.
- H5 (`5834a622`) — a una cuenta sin roles se le ofrecía agregar «otro» rol.
- H6 (`83070a13`) — la ayuda de carreras decía que abría la malla; además faltaba `favicon.ico`.
- H7 (`4ab21913`) — el diálogo de paralelos no decía de qué materia era.
- H8 (`0d4eb2c2`) — la vista previa de la malla dejaba vacío «Genera sílabo» cuando se importa como «Sí».
- H9 (`045d2230`) — el lápiz de una facultad abría una vista de solo lectura y obligaba a pulsar «Editar» otra vez.
- H10 (`bde978eb`) — en la vista previa de una importación, la columna «Resultado» quedaba fuera de la ventana y no se leía el error de la fila.

Sin cambiar, a decidir por el usuario:

- R1 — en Administración, «Eliminar» (borra todos los sílabos del proceso, también los aprobados) y «Finalizar» se ejecutan sin confirmación; «Eliminar periodo» sí la pide.

Sin explicar: una sola vez, `GET /coordination/academic/teacher-assignments` respondió 500 durante una corrida completa; no volvió en las tres siguientes ni dejó rastro en los registros.

Por diseño, anotado: un paralelo con un sílabo empezado, también uno reiniciado, ya no se puede eliminar.
