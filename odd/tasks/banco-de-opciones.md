# Banco de opciones de la carrera

Coordinación arma un banco de opciones por carrera y marca en qué campos aparece cada una; el docente, al escribir en un editor o en una celda de esos campos, abre un panel flotante y pega la opción donde está el cursor. Reemplaza la lógica actual de opciones del docente. Rama: main; el usuario decide commit y push.

## Specs

- S1 — Pedido (2026-12-02, textual): «ok, me dijeron otra cosa, verás en lo que es proyecto de carrera los docentes tengan como la posibilidad de que puedan elegir opciones, pero he aquí mi nueva propuesta, pensaba que el coordinador crea como una banco de opciones, y ahi el solo marca en que campos se mostrará y ya, sin más cosas raras, y eso aplicaría a los tiptap o celdas en donde se puedan escribir, imaginemos que estoy en el punto 6 y doy click en una celda, el coordinador como ya creo esas opciones entonces le aparecerá como algo flotante y ahí podrá dar click y le saldrá las opciones, para no meter demasiada lógica como ahora, para que no haya eso de que si lo llena el coordinador o lo llena el docente, así de simple».
- S2 — Decisiones del usuario (2026-12-02):
  - Alcance: «Por carrera»: un banco por carrera; cada opción se marca con los campos (o columnas de tabla) donde aparece y vale para todas las materias.
  - Lo actual: «Lo que me dijeron es que puede seguir siendo el campo, pero que esas opciones serían el equivalente a copiar y pegar texto, pero como digo, seguirá siendo libre escritura». Los campos siguen como hoy (quién los llena, textos de Coordinación, «El docente puede editar»); las opciones solo pegan texto.
  - Al elegir: «Se pega y se puede editar»: el texto se inserta donde está el cursor (editor o celda) y el docente lo puede cambiar; se pueden pegar varias.
- S3 — Decisiones del usuario (2026-12-02): el banco va «Por carrera»; sobre las opciones actuales por materia respondió «No, sería eso como tal el proyecto de carrera como tal» y, al aclarar, eligió «El proyecto pasa a ser el banco»: Proyecto de carrera deja de ser un texto por materia de Coordinación y pasa a ser solo el banco de opciones de la carrera marcadas por campo; el docente escribe libremente esos campos. Textos que Coordinación ya escribió por materia: «Descartarlos» (los borradores en curso conservan lo que tengan). «¿Quién lo llena?»: «Sí, solo dos» («Nadie (texto fijo)» y «Docente»). El botón «Opciones» lo ve «Solo el docente».
- S4 — Supuestos del agente (reemplazados por S3), que el usuario puede corregir: el banco reemplaza las opciones actuales del docente por materia («Elegir una / Elegir varias», «Insertar opción»); qué hacer con las opciones ya guardadas en producción se decide con el usuario tras el mapa.

## Tasks

- [ ] T1 (explorador) — Mapa de las opciones actuales (datos, API, web, documento, validación) y de los editores y celdas donde se escribe.
- [ ] T2 — Diseño, plan de datos existentes y decisión del usuario.
- [ ] T3 — Implementación (API y datos, pantalla de Coordinación, panel flotante del docente), pruebas y guías.
- [ ] T4 — Comprobación en el navegador y verificación independiente si toca datos guardados.

## Log

- L1 (2026-12-02) — Pedido: ver S1 y S2.
- L2 (2026-12-02) — Mapa (explorador): las opciones del docente viven en `valores_campo.valor_campo->'attrs'->'teacherOptions'` de las filas con `asignatura_id` (sin migración propia); en local hay 0. Decisiones del usuario en S3. Pausado: el usuario pidió antes pushear y aplicar las migraciones en producción para mostrar lo hecho.

