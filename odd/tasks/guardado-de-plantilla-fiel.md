# Guardado de plantilla fiel

Guardar la plantilla sin cambios no cuenta como cambio y no reordena su JSON. Rama: main; el usuario decide commit y push. Pruebas: vitest en `apps/api`.

## Specs

- S1 — Pregunta del agente: «si Admin abre la plantilla y pulsa «Guardar» sin cambiar nada, el sistema igual lo cuenta como plantilla cambiada… La corrección sería simple: si al guardar la plantilla queda exactamente igual, no se cuenta como cambio. Si cambió aunque sea un título, sí, como hoy. ¿Lo corrijo así?». Respuesta (2026-12-02, textual): «Ok, claro».
- S2 — Pregunta del agente: «Que el guardado no reordene las columnas del JSON». Respuesta (textual): «Está bien».
- S3 — Comportamiento:
  - Un guardado cuyo resultado es igual a la plantilla vigente no escribe nada. Eso incluye la definición, las secciones, los campos con sus definiciones, `campos_docente` y los logos.
  - Un guardado así tampoco cambia `plantilla_modificada_en`, ni los ids, ni las huellas, ni los valores.
  - Al reanudar, ningún sílabo enviado o aprobado vuelve a borrador por ese guardado.
  - Un cambio real, aunque sea un título, se guarda y cuenta como hoy.
  - La revisión de impacto (`draft/impact`) de un guardado sin cambios dice que no hay cambios y no anuncia sílabos que vuelven a borrador.
- S4 — `plantilla_silabo.definicion_plantilla` se guarda como `json` con las claves en el orden en que llegan, sin pasar por `jsonb`. Exportar e importar da el mismo orden.

## Tasks

- [x] T1 (S3, S4) — Guardado sin cambios y orden de claves. Ruta: delegada (trabajo paralelo con otros dos, superficies separadas). Riesgo: item 1, con verificación independiente. Evidencia: L2 (sin commit; el usuario decide).

## Log

- L1 (2026-12-02) — Pedido: ver S1 y S2. Ya pasaba antes de los cambios de la sesión (comprobado con HEAD 49c5b5a): `saveDefinition` (`template-provision.repository.ts`) guarda con `::jsonb` y reordena; `importTemplateJsonOf` reconstruye la estructura en cada guardado y los triggers ponen `plantilla_modificada_en`. Durante la pausa, `templateChangedSince` hace que al reanudar los sílabos enviados o aprobados vuelvan a borrador (conservan su texto).
- L2 (2026-12-02) — T1 hecho (S3, S4). `importTemplateJsonOf` compara, dentro de la transacción y con la plantilla bloqueada, lo que el guardado escribiría con lo guardado (`savesSameTemplate` en `templateRehearsal.ts`: definición tal como la leen los lectores, secciones, campos, posiciones y contenidos normalizados con el mismo código; más conteo de campos vigentes y permisos de IA). Si es igual no escribe nada y responde `{"message":"No había cambios que guardar.","changed":false}`; si solo cambia el orden o el formato del texto de la definición, reescribe solo ese texto y devuelve `plantilla_modificada_en` a su valor (sin reconstruir nada). `draft/impact` de un borrador igual responde sin cambios. `definicion_plantilla` se escribe con `::json` (crear, guardar, restablecer formato y semilla). Sin migración: al no escribir, los triggers no se disparan. RED observado: 3 pruebas del guardado, 1 de impacto y 3 del repositorio; GREEN: `vitest` api 191 archivos / 2912 pruebas, `tsc` limpio. Ensayo en copia de producción (`produccion-2026-12-01-2044-antes-editor-plantilla.dump` + `20261201160000_semanas_editables`, pausa por `pauseBoundProcess`): el primer guardado sobre esa copia sí cuenta como cambio porque lo guardado allí es anterior a normalizaciones del código actual (números de `semana`, `contenidos_predefinidos` como bloque, filas iniciales de `contribucion_perfil`); después de ese guardado (y devolviendo la fecha a la del respaldo) el guardado sin cambios no cambió nada (definición, fecha, secciones, campos, definiciones, `valores_campo`, `revisiones_silabo`, `silabos`), el impacto dijo sin cambios y al reanudar ningún sílabo volvió a borrador; el guardado con solo otro orden cambió únicamente el texto de la definición y exportar devolvió ese orden (`resultado, nivel, perfil`; `contenidos, semana, …`); el cambio de un título se guardó como hoy (422 `plantilla_cambiada`, con confirmación 3 enviados a borrador, texto conservado: keep 3, lose 0). Base de ensayo eliminada.

- L3 (2026-12-02) — Aviso del verificador: `draft/impact` decía «sin cambios» para un borrador con `new_fields` que toma la clave de un campo que la IA podía leer, aunque el guardado sí lo cuenta. Ahora impacto y guardado usan la misma prueba (`leavesTemplateAsItIs` en `templateRehearsal.ts`) con los mismos datos: secciones (cada campo marca `created` desde `new_fields` en `validatedSections`), definición y estado guardado (claves legibles por la IA y conteo de campos vigentes, leídos con `liveStateOn` y `allowedAiKeysOn`). RED: prueba de impacto con ese borrador (decía `affected:false`); GREEN: `vitest` api 191 archivos / 2913 pruebas, `tsc` limpio, eslint limpio en los archivos tocados.
