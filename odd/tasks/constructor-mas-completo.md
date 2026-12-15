# Constructor más completo (condiciones, validación, opciones, tipos)
Objetivo: cerrar la brecha con Google Forms/Formbricks/OpnForm tras `constructor-estilo-google.md`. Rama: main (el usuario hace sus commits; yo commiteo mis archivos, nunca push). Pruebas: `npx vitest run` (web), `tsc`, eslint. Sin migración: todo campo nuevo es opcional junto al actual.

## Specs
- S1 «8. Puedes añadir lo de escala y hora, por si acaso» → «Escala» y «Hora» salen en el menú de tipos.
- S2 «6. Ok, me parece genial eso» → validación de texto en una fila (longitud, expresión regular, mensaje de error) para «Respuesta corta» y «Párrafo»; se aplica en el formulario del docente y en el servidor.
- S3 «3. Sí, hagamoslo más completas» → condiciones más completas: varias reglas, Y/O, operadores según el tipo de la pregunta de origen (texto, número, opciones). Compatible con `mostrar_si` actual.
- S4 «4. Ok veamos como queda» → editar la condición desde la pregunta que depende (frase con selectores en su tarjeta).
- S5 «5. ok, hazlo» → panel «Probar» de fórmulas de tabla con valores de ejemplo.
- S6 «7. Ok hazlo» → edición masiva de opciones, opción «Otro», «Ninguna de las anteriores», mini barra de formato en el nombre, descripción de la sección.
- S7 «1. Déjalo como está / 2. Déjalo como está» → NO se arrastran tarjetas y NO hay vista previa en vivo.
- Supuestos (míos): acción de la condición = solo «mostrar»; mini barra de formato en el nombre requiere decidir cómo se guarda (se consulta antes).

## Tasks
- [x] T1 (S1) Escala y Hora en el menú — inline
- [x] T2 (S2) Validación de texto — inline
- [ ] T3 (S3) Condiciones completas (modelo, evaluadores web+API, avisos) — inline, Risk item 3
- [ ] T4 (S4) Editar condición desde la hija — inline
- [ ] T5 (S6) Edición masiva, «Otro»/«Ninguna», descripción de sección — inline
- [x] T6 (S5) Panel «Probar» de fórmulas — inline
- [ ] T7 cierre: docs, ayuda, tours, medición

## Log
- L1 (2026-12-15, usuario): «1. Déjalo como está 2. Déjalo como está 3. Sí, hagamoslo más completas 4. Ok veamos como queda 5. ok, hazlo 6. Ok, me parece genial eso 7. Ok hazlo 8. Puedes añadir lo de escala y hora, por si acaso»
- L2: mapa de condiciones: tres formas de `{pregunta, opciones[]}` (schema `templateForm.ts:69`, runtime `formDocuments.ts:91`, web `templateSections.ts:12`); dos evaluadores independientes (API `responseConditions.ts`, web `lib/responseConditions.ts`) que deben quedar idénticos; `fieldConditions`/`shape` descartan en silencio lo que no sea `{response, options}`.
- L3: T1 hecho: «Escala lineal» (junto a Número) y «Hora» en el menú; sus ajustes ya existían. Suite web 1764.
- L4: T2 hecho solo para «Respuesta corta» (el «Párrafo» es texto con formato; su validación queda fuera). `ajustes.validacion {regla, valor?, mensaje?}` (reglas: contiene, no_contiene, correo, url, longitud_minima/maxima, patron); campos de ajuste `textRule/textValue/textMessage` en nodos; API los acepta (`templateRuntime.ts`, notación `regla_texto`…). Sin migración. Shared 431+6, API 3099, web 1766.
- L5: T5 (parte): «Edición masiva» de opciones y botones «Otro»/«Ninguna de las anteriores» (opciones comunes, sin texto libre ni exclusión: no hay modelo para eso). Pendiente de T5: descripción de sección; la mini barra de formato del nombre NO se hace (el nombre es texto plano; guardarla con formato cambiaría el formato guardado).
- L6: T6 hecho: cuadro «Probar» en la validación de fórmulas de tabla (total de ejemplo → cumple/no cumple y cuánto). No se guarda.
