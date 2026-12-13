# Qué pasa con los sílabos cuando Administración cambia la plantilla

Reglas únicas para los cambios de formulario y de formato (el Word) según el estado del sílabo, una sola plantilla guardada y todo se informa al pulsar «Reanudar». Rama: main. Pruebas: vitest (`apps/api`, `apps/web`). Entrega: commits por unidad en main, sin subir.

## Specs

- S1 — Formato y borradores (A1, «ok»): los sílabos sin iniciar, en borrador o con corrección solicitada usan siempre el formato (Word) actual.
- S2 — Una sola plantilla (A2, «propuesta»): un sílabo en revisión se ve con el Word actual, y al guardar un Word nuevo el anterior se borra siempre (archivo y registro), aunque algún sílabo enviado o aprobado lo haya usado. Supuesto: cuando un PDF necesita el Word con que se envió y ya no existe (PDF aprobado que se rehace, sílabo de un proceso cerrado), se usa el Word actual.
- S3 — Cambio de formato a mitad del proceso (A3): «Depende, se tomar por hecho que si administración cambió el formato e mitad de ciclo entonces debe empezar todo, debe volver a borrador y ahi generarlo de nuevo». Con la respuesta a la pregunta «A2 y A3» («También vuelve a borrador»): al reanudar, los sílabos en revisión y los aprobados cuyo Word de envío no es el actual vuelven a borrador.
- S4 — Cambio de formulario (B1 «Si afecta», B2 «Igual», B3 «Sí», B5 «Nombre si afecta, No la ayuda», y la respuesta «Enviados y aprobados»): al reanudar, los sílabos en revisión y los aprobados cuyo formulario de envío no es igual al actual vuelven a borrador. Cuenta cualquier cambio del formulario (preguntas agregadas, opcionales u obligatorias, borradas, opciones, nombres) salvo la ayuda de una pregunta. Las respuestas que el formulario nuevo ya no acepta se pierden, en todos los estados, como hoy.
- S5 — Los aprobados también (B4): «No, recuerda, administración es remponsable del cambio de plantilla porque ellos se basan SEGÚN la normativa si es que llegase a cambiar, así que si no lo hicieron oportunamente, no importa, que afecte a todos, porque es un formato insitucional, así que deben hacerse responsables». Un aprobado afectado por S3 o S4 vuelve a borrador.
- S6 — Sin avisos al editar (C1): «De hecho eso es molesto a cada rato, porque recuerdo que lo edité varias veces y si aparecía a cada rato eso, mira como calmar eso, diría que salga solo cuando le doy a reaunudar». Al guardar la plantilla no sale «Sílabos afectados»; se quita el aviso «Plantilla modificada durante la pausa» (respuesta «Quitarlo»). Lo que va a pasar se muestra solo al pulsar «Reanudar».
- S7 — Proceso cerrado (C2 «No, sin eso»): no hay aviso aparte con el proceso cerrado. Al reabrirlo (respuesta «Sí, las mismas», nota «Depende, se edito la plantilla? pues si, lo mismo»): si la plantilla se editó, se aplican las mismas reglas que al reanudar.
- S8 — Avisos (C3): «No, para qué avisar a coordinación? De ganita, lo mismo que antes, regresa a borrador y ya». Los avisos a docentes, Coordinación y Biblioteca quedan como están hoy.
- S9 — Proceso nuevo (C4 «Sí»): los sílabos de un proceso nuevo empiezan con la plantilla actual.
- S10 — Guardar junto (D1, «propuesta»): el formulario y el Word se guardan juntos o ninguno; si el Word se rechaza, el formulario no queda guardado.
- S11 — Documentación y ayudas del sistema actualizadas con estas reglas.

## Tasks

- [ ] T1 (S3, S4, S5, S7, S8) — Regla de impacto al reanudar y reabrir: comparar el formulario (sin la ayuda) y el Word del envío con los actuales. Ruta: delegada (unidad A, paralela).
- [ ] T2 (S1, S2) — PDF con el Word actual cuando el del envío ya no existe. Ruta: delegada (unidad B, paralela).
- [ ] T3 (S2, S6, S10) — Guardar formulario y Word juntos, borrar siempre el Word anterior, sin «Sílabos afectados» al guardar y sin el aviso de la pausa. Ruta: delegada (unidad C, paralela).
- [ ] T4 (S11) — Documentación y verificación de conjunto. Ruta: en línea.

## Log

- L1 (2026-12-13) — «creo que para esa logica de negocio tenemos que plantear escenarios y ahi ver que debería hacer el sistema, con eso cubririamos todo, empieza»
- L2 (2026-12-13) — Mapa del comportamiento actual (explorador de solo lectura, comprobado a mano `RETURNED_STATES` en `templateImpact.ts:19`): la plantilla solo se edita sin proceso abierto; los cambios de formulario se aplican al reanudar o reabrir (`reopenCatchUp.ts`); un aprobado podía volver a borrador; un Word solo cambia `plantilla_modificada_en` y encendía el aviso de la pausa; el Word viejo se guardaba si un envío o un `closed_document` lo usaba; el formulario y el Word se guardaban en dos pasos.
- L3 (2026-12-13) — Respuestas del usuario a los escenarios: «A1. ok / A2. propuesta / A3. Depende, se tomar por hecho que si administración cambió el formato e mitad de ciclo entonces debe empezar todo, debe volver a borrador y ahi generarlo de nuevo / A4. Propuesta / B1. Si afecta / B2.Igual / B3. Sí / B4. No, recuerda, administración es remponsable del cambio de plantilla porque ellos se basan SEGÚN la normativa si es que llegase a cambiar, así que si no lo hicieron oportunamente, no importa, que afecte a todos, porque es un formato insitucional, así que deben hacerse responsables / B5. Nombre si afecta, No la ayuda / C1.De hecho eso es molesto a cada rato, porque recuerdo que lo edité varias veces y si aparecía a cada rato eso, mira como calmar eso, diría que salga solo cuando le doy a reaunudar / C2. No, sin eso / C3. No, para qué avisar a coordinación? De ganita, lo mismo que antes, regresa a borrador y ya / C4. Sí / D1.propuesta»
- L4 (2026-12-13) — Preguntas de cierre: formulario → «Enviados y aprobados»; formato con un sílabo en revisión → «También vuelve a borrador»; aviso de la pausa → «Quitarlo»; reabrir un proceso cerrado → «Sí, las mismas», con la nota «Depende, se edito la plantilla? pues si, lo mismo».
- L5 (2026-12-13) — Rutas: tres unidades paralelas con superficies separadas (razón: unidades independientes de varios minutos cada una y contexto del padre largo). Riesgo: ítem 1 (cambia estados de sílabos guardados y borra archivos para siempre). Verificador independiente al final.
