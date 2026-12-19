# Carpetas del bucket con nombres legibles

Ordenar el bucket con nombres que una persona entienda, borrar las copias de vista previa cuando ya no sirven y no dejar archivos viejos. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido (2026-12-19): «la idea es usar nombres e ids, porque como lee un usuario un id?», «lo de vista previas entonces separemos por facultad, carrera, y materia, porque entiendo que eso luego se borrará … o mejor lo resolvemos desde que un silabo ya está como tal aprobado?», «los archivos viejos no deberían quedarse», «solo en plantillas ahora que se llame formato-silabo y si, haz como dices el resto».
- S2 — Plantilla: `formato-silabo/plantilla-<fecha>.docx` (corregido en L3); al subir otra se borra la anterior (ya lo hacía `deleteOtherDocuments`).
- S3 — Vista previa: `vistas-previas/<periodo>/<facultad>/<carrera>/<materia>-<paralelo>/<huella>.pdf`, con los nombres de los datos académicos del sílabo. Se sigue reutilizando por huella dentro de la carpeta del sílabo.
- S4 — Al quedar aprobado un sílabo (su PDF oficial guardado) se borra su carpeta de vista previa. Al finalizar un proceso de sílabos se borra `vistas-previas/<periodo>/` de su periodo.
- S5 — PDF oficial: `silabos/<periodo>/<facultad>/<carrera>/<materia>-<paralelo>.pdf`. Si el sílabo se aprueba otra vez, el nuevo es `<materia>-<paralelo>-2.pdf` y el anterior se conserva (ver L2).
- S6 — Documentos de apoyo: `documentos-apoyo/<facultad>/<carrera>/<titulo>/original.<ext>` y `vista.pdf`. Si dos documentos de la carrera dan la misma carpeta, el segundo lleva `-2`, `-3`… Al reemplazar el archivo, el anterior se borra.
- S7 — Logo de facultad: sigue `logos/facultades/<facultad>/logo-<fecha>.png` y borra el anterior (ya lo hacía).
- S8 — Un script mueve los archivos existentes a las rutas nuevas y actualiza `archivos.ruta_archivo` con el permiso de mantenimiento `app.reinicio_institucional`; borra las copias de vista previa viejas y los objetos que ningún registro usa. Primero en local; en producción solo con autorización del usuario.

## Tasks

- [x] T1 (S2) — nombre `formato-silabo` en `templateFormRoutes.ts`. Hecho: 5b580f9a.
- [x] T2 (S3) — ruta de la copia según `academic_context` en `pdfCache.ts` / `syllabusExportStore.ts`. Hecho: 5b580f9a.
- [x] T3 (S4) — borrar la carpeta del sílabo al completar la exportación y la del periodo al finalizar el proceso. Hecho: 5b580f9a.
- [x] T4 (S5) — ruta y reemplazo del PDF oficial en `syllabusExport.ts`. Hecho: 5b580f9a y el commit de T6.
- [x] T5 (S6) — rutas de documentos de apoyo en `supportDocumentWrites.ts`. Hecho: 94d1b626.
- [x] T6 (S8) — script de reorganización; correrlo en local. Hecho: commit de T6; aplicado en local.
- [x] T7 — `temp/sistema.md`. Hecho: commit de T6.

## Log

- L1 (2026-12-19) — pedido original, ver S1. Estructura anterior: `documentos-apoyo/<id-carrera>/<id-documento>/`, `vistas-previas/<huella>.pdf` plano, `silabos/<periodo>/<código-carrera>/<materia>-<paralelo>-revision-<N>-<fecha>.pdf`, `plantillas/plantilla-<fecha>.docx`.
- L2 (2026-12-19) — `archivos` tiene el trigger `proteger_archivo`: un registro no se puede cambiar y solo se borran los de documentos de apoyo, plantilla y logos. Por eso el PDF oficial de una aprobación anterior no se reemplaza (queda como historial y el nuevo lleva `-2`) y el script cambia rutas con `app.reinicio_institucional`, el permiso de mantenimiento que ya usa el sistema. En local: 3 archivos movidos y 17 borrados (15 logos de facultades de prueba, 1 logo reemplazado y 1 vista previa plana); un segundo ensayo no encuentra nada. Producción: pendiente de autorización.
- L3 (2026-12-19) — Corrección del usuario: «no, lo de formato-silabo era el nombre de carpeta». La carpeta pasa a `formato-silabo/` y el archivo vuelve a `plantilla-<fecha>.docx`; el script mueve también lo que quedó como `plantillas/formato-silabo-…`.
