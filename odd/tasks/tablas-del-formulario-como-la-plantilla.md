# Tablas del formulario como la plantilla

Las tablas que se llenan en el formulario toman sus encabezados y sus columnas del diseño de la tabla de la plantilla, no de la lista de campos. Rama: main; el usuario decide commit y push. Pruebas: vitest en `apps/web`.

## Specs

- S1 — Pedido (2026-12-01, textual), con captura del punto 9 en el formulario (columna «Nivel de contribución» con botones ALTA (A), MEDIA (M), BAJA (B)) y captura de la plantilla (encabezado «Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)» sobre tres columnas ALTA (A) | MEDIA (M) | BAJA (B), con una X en la elegida): «Ahora acá, como que no se ve igual no?, Es que es el mismo problema que veo que cometes, y es que debe parecerse tal cual a la plantilla».
- S2 — Regla general, sacada del diseño (decisión del agente según S1):
  - Encabezados: las filas de la tabla de la plantilla que tienen solo encabezados y están justo encima de la fila que se repite por la lista, con sus celdas combinadas.
  - Columnas: las celdas de la fila que se repite, en su orden.
  - Una celda `campo` es el campo para escribir, como hoy. Una celda `campo` + `opcion` es una casilla que se marca: muestra la marca de la plantilla (X por omisión) si el valor es esa opción; al pulsarla queda elegida esa opción y al pulsar la marcada se borra. Una celda `contador` muestra el número, de solo lectura.
  - Sin fila repetida en el diseño, la tabla sigue como hoy (columnas por campos).
- S3 — Se mantienen las acciones (quitar y limpiar fila), el pie «Total de horas» y el estilo de celda editable, sin cuadro interior. La tabla de unidades pasa a tener los encabezados agrupados del documento.

## Tasks

- [x] T1 (S2, S3) — Columnas y encabezados desde el diseño en la tabla del formulario, con casillas de opción. Ruta: delegada (respaldo de contexto de la sesión larga). Sin commit (lo decide el usuario).
- [x] T2 — Comprobación en el navegador, comparando con la vista previa. Ruta: inline.

## Log

- L1 (2026-12-01) — Pedido: ver S1. Punto 9: en la plantilla, la fila `repetir_por: "filas"` tiene las celdas `resultado`, `nivel`/`alta`, `nivel`/`media`, `nivel`/`baja` y `perfil`; los encabezados son dos filas (`Nivel de contribución…` con `columnas_combinadas: 3`, y debajo ALTA, MEDIA y BAJA).
- L2 (2026-12-01) — T1. `apps/web/src/lib/blocks/layoutColumns.ts` reemplaza a `counterColumns.ts` (borrado): el mismo recorrido del diseño devuelve, por lista, las columnas de la fila repetida (`campo`, `campo` + `opcion`/`marca`, `contador` o número de fila, texto fijo) y las filas de encabezado justo encima, con sus celdas combinadas, variables resueltas y celdas vacías donde ninguna fila de encabezado cubre la columna. `BlockForm` dibuja con eso (y, sin fila repetida, con una columna por dato como antes). Sin filas de encabezado encima, la tabla no lleva encabezado. RED: 7 pruebas fallando (3 en `ContributionBlockForm.test.tsx`: encabezado de dos filas y casillas, marca y borrado, bloqueado; 4 en `FieldResponseEditor.test.tsx` con el encabezado agrupado de las unidades). GREEN: `npx vitest run src/components src/lib src/app` 183 archivos, 1373 pruebas pasan; `tsc` y `eslint` sin errores. `DocumentBlockContent.tsx` dibuja el diseño del documento y no usa `table()`: no cambia. Siguiente: T2.
- L3 (2026-12-01) — T2, en el navegador del docente. Punto 9: encabezado de dos filas («Nivel de contribución (…)» sobre ALTA (A) | MEDIA (M) | BAJA (B)), y en cada fila el texto, tres casillas con X en el nivel guardado y el perfil, igual que la plantilla (captura). Punto 6: encabezado de tres filas como el documento (Horas por semana sobre DOCENCIA/ESTUDIANTE y ACD/APE/AA; ACTIVIDADES DE APRENDIZAJE sobre las tres actividades) y «Semanas» editable. Sin commit.
