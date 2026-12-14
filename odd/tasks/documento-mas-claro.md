# Documento de la plantilla más claro

Objetivo: que el administrador vea en la hoja qué es dato del sistema, respuesta del docente, fila que se repite, valor calculado o bloque condicional, y pueda comprobarlo con un ejemplo. Rama: main. Pruebas: vitest por paquete.

## Specs

- S1 — «Vista con datos de ejemplo, con interruptores»: «Ver formato» tiene un modo «Con ejemplo» que muestra la hoja rellena (varias filas en las tablas repetibles, celdas unidas aplicadas) y un selector por cada condición para ver cada variante (por ejemplo, si hay horas de prácticas: sí/no).
- S2 — «Bloques visibles en la hoja»: en el editor, lo condicional tiene un aviso al inicio y otro de cierre «Fin de…»; las tablas con filas repetibles dicen que se repiten. Los avisos solo existen en el editor y no se guardan en el Word.
- S3 — «Panel de la tabla»: un panel lateral del editor muestra, para la pregunta seleccionada en la hoja, de dónde viene, su tipo, su condición y, si es tabla, qué filas se repiten, qué celdas se unen y qué se suma, con el botón «Redibujar desde el formulario».
- S4 — «Insertar la pregunta entera»: se elige la tabla en `{{` y la hoja la dibuja ya enlazada (ya existe; se conserva y se cubre con pruebas).
- S5 — «Distinguir los tipos de campo por color e ícono»: respuesta del docente, dato del sistema, valor calculado (Σ), fila que se repite (↻) y marca «X» se reconocen a simple vista.
- S6 — «Resaltado cruzado»: al seleccionar un campo en la hoja se resalta su pregunta en el panel, y al pulsar una pregunta del panel se selecciona su campo en la hoja.
- S7 — «Revisión de la plantilla»: el panel lista las preguntas que no están puestas en el documento, los campos cuya clave ya no existe y las tablas desfasadas del formulario.

Supuestos: los avisos y los glifos (↻, Σ) se agregan al servir la hoja y se quitan al guardarla, igual que los avisos de condición de hoy. El ícono dibujado dentro del chip (engranaje/documento) vive en la imagen de ONLYOFFICE (`infra/onlyoffice/iconos.js`) y no se cambia.

## Tasks

- [x] T1 (S1) — delegada (unidad independiente: API + pantalla «Ver formato»); API 3099 y web 1749 pasan; en vivo: «Con ejemplo» devuelve 200 con el PDF y los selectores «Caso de prueba».
- [x] T2 (S2, S5) — en línea: signos «↻»/«Σ», letrero de tabla y cierre «Fin del bloque» al abrir la hoja; se quitan al guardar. Commit 5f4278f.
- [x] T3 (S3, S6, S7) — en línea: panel «Estructura» y mensajes con el complemento (`inventario`, `seleccion`, `ir`); comprobado en vivo con el editor real. Commit 5f4278f.
- [x] T4 (S3) — en línea: «Redibujar desde el formulario» (`ApiTable.ReplaceByElement`), comprobado en vivo: 87 claves antes y después, letra conservada. Commit 5f4278f.
- [x] T5 (S4, todas) — documentación en `docs/sistema.md`, texto de la guía; S4 ya existía y se conserva.

## Log

- L1 (2026-12-13) — «ok, veamos como queda, haz todo a ver que tal y al finale me dices como probar o distinguir» (sobre las siete ideas propuestas: vista con ejemplo, bloques visibles, panel de la tabla, insertar la pregunta entera, tipos de campo por color e ícono, resaltado cruzado, revisión de la plantilla).
- L2 (2026-12-13) — Evidencia: API 3099, shared 427 y web 1749 pruebas pasan; `tsc` sin errores (salvo `.next/types/validator.ts`). En vivo (Chromium aparte, no las ventanas del usuario): el panel lista 25 preguntas puestas; al elegir una celda de «Unidades curriculares» muestra «Se repiten por cada fila…», «3 celdas se calculan solas» y «Coincide con el formulario»; «Redibujar» deja 87 claves y 9 tablas; «Con ejemplo» dibuja el PDF con los dos casos de prueba.
- L3 — Riesgo: ítem 1/3 por el refactor que el escritor hizo de `buildSyllabusSnapshot`/`filledTemplate` (los usan los sílabos reales); lleva un verificador independiente.
- L4 (2026-12-14) — «no sirve mucho eso de estrcutura, borralo nomás». Se quita el panel «Estructura», su botón, los mensajes del complemento y «Redibujar» (S3, S6, S7 quedan descartados). Se conservan los signos «↻»/«Σ», los letreros, el cierre de bloque y «Con ejemplo».
