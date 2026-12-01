# Firma de biblioteca sin tabla

La tabla «Bibliografía verificada por» del punto 11 se quita: debajo de la bibliografía complementaria queda solo la firma de biblioteca. Se cambia en la plantilla (Administración, plantilla oficial y migración para producción). Rama: Giossue/seadragon. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-01, textual): «una cosa que me dijeron que toca cambiar en la plantilla, dijeron que esa tabla de firma de biblioteca toca cambiar [captura], dijeron que mejor se ocupe este espacio debajo nada mas, de la ultima bibliografía como tal, tendrías que editar la plantilla del silabo en admin».
- S2 — Respuesta (textual) a «¿sin tabla, solo líneas, o fila al final de la tabla?»: «no, o sea solo la firma tal cual». El campo `verificacion_bibliografia` queda con un solo párrafo con la variable `firma_bibliotecario`: sin tabla, sin «Bibliografía verificada por», «Firma:», nombre, «Biblioteca» ni «Fecha de verificación». Sin firmar se ve el espacio y «Firma de biblioteca»; firmado, el sello «Firmado electrónicamente por …».
- S3 — La plantilla local se cambia desde Administración (pausar el proceso, editar, reanudar). La plantilla oficial (`officialTemplate.json`) trae lo mismo.
- S4 — Producción recibe el cambio con una migración: solo cambia la definición vigente de `verificacion_bibliografia` si todavía es la tabla con la firma de biblioteca; no toca valores, revisiones enviadas ni `plantilla_modificada_en`. Respaldo de producción antes.
- S5 — Respuesta (2026-12-01, textual) a «¿muestro «Firma de biblioteca» en Admin?»: «si ahi toca poner algo como (Espacio para firma de biblioteca) o algo así, pero claro, en el documento oficial no iría como tal ese texto». La vista de la plantilla de Administración muestra «(Espacio para firma de biblioteca)» donde va cada firma; el sílabo, el PDF y el Word no.

## Tasks

- [x] T1 (S2–S4) — Plantilla oficial, fixtures, migración, documentación. Ruta: inline.
- [x] T2 (S3) — Plantilla local desde Administración. Ruta: inline (navegador Admin).
- [x] T3 (S4) — Migración probada en una copia del respaldo de producción.
- [x] T4 (S5) — «(Espacio para firma …)» en la vista de la plantilla de Administración. Ruta: inline.

## Log

- L1 (2026-12-01) — Pedido: ver S1 y S2.
- L2 (2026-12-01) — Producción (solo lectura): la definición vigente es la misma tabla que la local salvo el espacio final en «Fecha de verificación: »; 0 valores guardados en ese campo. La firma es texto (`stamp` en `snapshotDocuments.ts`), no imagen.
- L3 (2026-12-01) — Hecho. RED/GREEN en `contributionBlock.test.ts` («the library verification is only the library signature»). Plantilla local cambiada desde Administración («Editar JSON»; proceso local pausado para editar). Respaldo `~/respaldos/silabos/produccion-2026-12-01-0800-antes-firma-biblioteca-sin-tabla.dump`; en una copia, la migración solo cambia esa definición y `plantilla_silabo.actualizado_en`, y otra corrida no cambia nada; copias borradas. Las 3 revisiones locales conservan la tabla. Pruebas: API 2848 (una corrida con 1 fallo que no se repitió en dos corridas más), web 1513 (+4 omitidas), shared 173.
- L4 (2026-12-01) — Pregunta del usuario: «porque en admin sale "Sin contenido"?». La vista de Admin dibuja la firma con su valor, vacío sin firmar; pendiente de que el usuario decida si se muestra «Firma de biblioteca» ahí.
- L5 (2026-12-01) — T4: RED/GREEN en `TemplateFieldContent.test.tsx`; vale para toda variable de firma (`isSignatureVariable`), así que la tabla «Revisión y aprobación» también muestra «(Espacio para firma del docente)» y «(Espacio para firma de coordinación)». Visto en el navegador de Admin.
