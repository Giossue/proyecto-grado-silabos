# Bloques desde cero

Objetivo: quitar los 7 bloques preconstruidos («Diseño fijo») de la plantilla y que el admin pueda construir esas partes desde cero con las tarjetas, por partes, sin romper nada entre una parte y otra.
Rama: `main` (el usuario hace sus commits). Entrega: por partes (una fase por capacidad nueva de las tarjetas). Pruebas: vitest (`apps/web`, `apps/api`, `packages/shared`), golden del Word, e2e con permiso del usuario.

## Specs

- S1 — Pedido: «Tenemos que deshacernos de los bloques preconstruidos y poder hacer esto desde cero con la interfaz». Los 7 bloques de `officialTemplate.json › tablas`: identificacion, objetivos_especificos, resultados_aprendizaje, unidades, evaluacion, bibliografia, contribucion_perfil.
- S2 — Alcance elegido: «Por partes». Primero los simples, luego se enseña a las tarjetas lo que falta (tablas dentro de tablas, sumas, catálogo) y se pasan unidades y bibliografía. «Nada se rompe entre medio».
- S3 — Documento: «Idéntico a la UEB», nota del usuario: «tiene que ser igual». El Word/PDF y la vista previa salen iguales que hoy (celdas combinadas, colores, numeración de unidades, totales). Prueba: los golden del documento no cambian.
- S4 — Datos: «Pasarlas a las tarjetas». Las respuestas de los sílabos en curso se copian a los campos nuevos con una migración; en producción, con respaldo, ensayo y confirmación (memoria «Migraciones en producción»). Los sílabos enviados o aprobados conservan su definición congelada.
- S5 — Unidades: «Semanas dentro de cada unidad». Las tarjetas tendrán «tabla dentro de tabla».
- S6 — Lo que hoy hacen los bloques y debe seguir funcionando salvo que el usuario diga otra cosa (supuesto, a confirmar fase por fase): reglas (horas de unidades = horas de la asignatura; resultados = cantidad de objetivos; resultados copiados a unidades; evaluación visible solo con `horas_practicas` distinto de 0), datos del sistema en la identificación, grupo de discapacidad con campos que solo aparecen con «sí», búsqueda en el catálogo de Biblioteca (Koha) en bibliografía, círculo de elección y encabezados combinados en contribución al perfil, el banco de opciones de la carrera y lo que la IA puede leer.

## Tasks

Enfoque (L4): se conserva el motor y el formato guardado; el diseñador de tablas aprende a leer y crear lo que usa cada bloque. Cuando un bloque oficial pasa la ida y vuelta idéntica (`readTable` → `buildTable` → igual, `repeatableTable.ts:308-322`) deja de estar bloqueado y es una tarjeta normal. Cada fase: prueba de ida y vuelta idéntica, prueba «desde cero», golden sin cambios, revisión de solo lectura de datos en curso (0 cambios).

- [x] T1 — Plan de fases (delegado, plan). Hecho (L4).
- [ ] T2 — Fase 1: «Lista» (entradas con viñetas) + «Misma cantidad que…»; objetivos_especificos, resultados_aprendizaje. Riesgo 3.
- [ ] T3 — Fase 2: estilo de encabezado + «Buscar en el catálogo de Biblioteca»; bibliografia.
- [ ] T4 — Fase 3: encabezados de varias filas con celdas combinadas + elección «círculo»; contribucion_perfil.
- [ ] T5 — Fase 4: «Tabla fija» con estilo, combinaciones, datos del sistema y «Mostrar solo si (dato del sistema)»; evaluacion.
- [ ] T6 — Fase 5: tabla fija con preguntas dentro (grupo sí/no); identificacion (y caso especial de la IA, `readableFields.ts:9,16`).
- [ ] T7 — Fase 6: «Tabla dentro de tabla», numeración, sumas y totales, reglas con datos del sistema (horas), «Copiar de»; unidades.
- [ ] T8 — Fase 7: limpieza (quitar «Diseño fijo» de bloques, `TemplateFormTableSimple`, `TemplateFormFixedProperties`), docs, ayuda y manuales.

## Log

- L1 (2026-12-09) — Pedido del usuario: «Tenemos que deshacernos de los bloques preconstruidos y poder hacer esto desde cero con la interfaz» (captura de «Identificación institucional», «Diseño fijo»).
- L2 (2026-12-09) — Mapa del explorador: el motor de bloques ya es genérico (`definition.blocks[kind]` con `label, props, value, rules, layout, catalog`, `apps/api/src/server/configuration/blockDefinition.ts:20`); las tablas del diseñador de columnas también son bloques (`repeatableTable.ts:148`). Lo que falta en las tarjetas: tablas fijas con estilo y celdas combinadas, listas simples, listas dentro de listas, numeración/totales/conteos, enlaces entre campos, reglas contra datos del sistema, condiciones dentro del bloque, catálogo de Biblioteca, círculo y encabezados de varias filas. Datos: `valores_campo.valor_campo` guarda el documento con `attrs.value` y una huella (`huella_definicion_campo`) que decide reofrecer respuestas y conservar/perder al cambiar la plantilla; los sílabos enviados/aprobados guardan la definición congelada. Riesgos: unidades (listas anidadas, regla de horas, `copiar_de`, migración `legacyUnits.ts`), catálogo Koha, destinos del banco de opciones (`campo/ruta`), valores en curso, la definición oficial como respaldo y semilla, golden del Word, caso especial de la IA para identificación.
- L3 (2026-12-09) — Respuestas del usuario: alcance «Por partes»; documento «Idéntico a la UEB» («tiene que ser igual»); datos en curso «Pasarlas a las tarjetas»; unidades «Semanas dentro de cada unidad».
- L4 (2026-12-09) — Plan (agente de plan): mantener motor y formato; ampliar el diseñador por fases (tabla de Tasks). Así no cambian tipo de bloque, esquema, diseño, claves, rutas ni `fieldFingerprint`; los destinos del banco y las instantáneas viejas siguen valiendo; la «migración» de S4 se vuelve una revisión de solo lectura que debe dar 0 cambios. Se descarta partir bloques en campos sueltos (reescribir respuestas, huellas, banco, enlaces; alto riesgo). Decisión técnica del padre: la plantilla oficial conserva los nombres internos `objetivos_especificos`, `resultados_aprendizaje`, etc. (los usan el banco y las instantáneas). Preguntas al usuario: S4 como revisión sin reescritura; nombre del tipo nuevo; orden de fases.
- L5 (2026-12-09) — Respuestas del usuario: S4 como revisión sin reescritura «Sí, así está bien», nota: «si, haz una backup porfa»; tipo nuevo «Tipo «Lista» aparte»; orden «De lo simple a lo difícil» (bibliografía → contribución → evaluación → identificación → unidades). Respaldo local hecho: `~/respaldos/silabos/local-20261209-1639-antes-bloques-desde-cero.dump` (`pg_dump -Fc`, 38 tablas con datos). El respaldo de producción necesita confirmar la conexión de `~/.pgpass` (pendiente de pedir al usuario cuando toque revisar datos reales). T2 (fase 1) en curso: escritor (motivo: respaldo de contexto); riesgo 3 → verificador independiente al final.
