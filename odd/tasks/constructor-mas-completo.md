# Constructor más completo (condiciones, validación, opciones, tipos)
Objetivo: cerrar la brecha con Google Forms/Formbricks/OpnForm tras `constructor-estilo-google.md`. Rama: main (el usuario hace sus commits; yo commiteo mis archivos, nunca push). Pruebas: `npx vitest run` (web), `tsc`, eslint. Sin migración: todo campo nuevo es opcional junto al actual.

## Specs
- S1 «8. Puedes añadir lo de escala y hora, por si acaso» → «Escala» y «Hora» salen en el menú de tipos.
- S2 «6. Ok, me parece genial eso» → validación de texto en una fila (contiene, correo, enlace, longitud y mensaje de error; la expresión regular se quitó, L17) para «Respuesta corta» y «Párrafo»; se aplica en el formulario del docente y en el servidor.
- S3 «3. Sí, hagamoslo más completas» → condiciones más completas: varias reglas, Y/O, operadores según el tipo de la pregunta de origen (texto, número, opciones). Compatible con `mostrar_si` actual.
- S4 «4. Ok veamos como queda» → editar la condición desde la pregunta que depende (frase con selectores en su tarjeta).
- S5 «5. ok, hazlo» → panel «Probar» de fórmulas de tabla con valores de ejemplo.
- S6 «7. Ok hazlo» → edición masiva de opciones, opción «Otro», «Ninguna de las anteriores», mini barra de formato en el nombre, descripción de la sección.
- S7 «1. Déjalo como está / 2. Déjalo como está» → NO se arrastran tarjetas y NO hay vista previa en vivo.
- Supuestos (míos): acción de la condición = solo «mostrar»; mini barra de formato en el nombre requiere decidir cómo se guarda (se consulta antes).

## Tasks
- [x] T1 (S1) Escala y Hora en el menú — inline
- [x] T2 (S2) Validación de texto — inline
- [x] T3a (S3) modelo compartido: `condiciones {union, reglas[]}` + evaluador + esquema + puente a nodos + sistema (`syllabusForm`) — inline, Risk item 3
- [x] T3b (S3) API: evaluador, validación de nodos, lecturas — inline
- [x] T3c (S3) web: evaluador, conversiones, borrador, texto de la etiqueta — inline
- [x] T3d (S3,S4) interfaz: constructor de reglas «Mostrar solo si…» en la pregunta que depende (estilo OpnForm: «Cuando [pregunta] [operador] [valor]», «+ regla», Y/O) y «Elegir y mostrar» se junta con «Elegir una» (sin «Agregar pregunta» por opción) — inline
- [ ] T3e docs, ayuda, tutorial
- [x] T5 (S6) Edición masiva, «Otro»/«Ninguna», descripción de sección — inline
- [x] T6 (S5) Panel «Probar» de fórmulas — inline
- [ ] T7 cierre: docs, ayuda, tours, medición

- [x] T8 quitar «Responde el sistema» (modelo, API, constructor, vista del docente) — inline, Risk item 1/3

## Log
- L1 (2026-12-15, usuario): «1. Déjalo como está 2. Déjalo como está 3. Sí, hagamoslo más completas 4. Ok veamos como queda 5. ok, hazlo 6. Ok, me parece genial eso 7. Ok hazlo 8. Puedes añadir lo de escala y hora, por si acaso»
- L2: mapa de condiciones: tres formas de `{pregunta, opciones[]}` (schema `templateForm.ts:69`, runtime `formDocuments.ts:91`, web `templateSections.ts:12`); dos evaluadores independientes (API `responseConditions.ts`, web `lib/responseConditions.ts`) que deben quedar idénticos; `fieldConditions`/`shape` descartan en silencio lo que no sea `{response, options}`.
- L3: T1 hecho: «Escala lineal» (junto a Número) y «Hora» en el menú; sus ajustes ya existían. Suite web 1764.
- L4: T2 hecho solo para «Respuesta corta» (el «Párrafo» es texto con formato; su validación queda fuera). `ajustes.validacion {regla, valor?, mensaje?}` (reglas: contiene, no_contiene, correo, url, longitud_minima/maxima, patron); campos de ajuste `textRule/textValue/textMessage` en nodos; API los acepta (`templateRuntime.ts`, notación `regla_texto`…). Sin migración. Shared 431+6, API 3099, web 1766.
- L5: T5 (parte): «Edición masiva» de opciones y botones «Otro»/«Ninguna de las anteriores» (opciones comunes, sin texto libre ni exclusión: no hay modelo para eso). Pendiente de T5: descripción de sección; la mini barra de formato del nombre NO se hace (el nombre es texto plano; guardarla con formato cambiaría el formato guardado).
- L6: T6 hecho: cuadro «Probar» en la validación de fórmulas de tabla (total de ejemplo → cumple/no cumple y cuánto). No se guarda.
- L7 (2026-12-15, usuario): «sí, sería condiciones, lo que pasa es que lo que tenemos de elegir y mostrar lo veo muy a medida, porfa elige lo mejor, lo que ya existe y adoptemoslo en nuestro sistema»
- L8 decisión: se adopta el patrón de OpnForm/Formbricks (la condición vive en la pregunta que depende, «Cuando [pregunta] [operador] [valor]», varias reglas con Y/O, pastilla resumen) en lugar de colgar preguntas bajo cada opción. Compatibilidad: `mostrar_si` sigue leyéndose (una regla «es uno de»); lo nuevo se guarda en `condiciones` solo si hace falta; las preguntas ya colgadas siguen funcionando. Acción de la regla: solo «mostrar». Orígenes permitidos: opciones, respuesta corta, número y escala.
- L9: T3a/T3b hechos: `lib/conditions.ts` (reglas, Y/O, `RuntimeCondition` compatible con `{response, options}`), `condiciones` en el esquema del formulario con su validación, puente a nodos (`formConditions`), `syllabusForm` resuelve reglas del sistema dentro de condiciones con varias reglas, avisos de tabla, API (evaluador, `defineCondition`, `fieldConditions`, opciones usadas, notación en español, IA, caso de prueba). Todo lo viejo sigue igual (pruebas existentes sin cambios): shared 437, API 3103.
- L10: T3c hecho: la web evalúa y convierte condiciones con reglas (`responseConditions.ts`, `templateFormJson.ts` ida y vuelta idéntica, `templateSections.ts`), `setFieldRules` en el borrador, texto y problemas de la etiqueta, nesting por reglas. Las preguntas de texto/número/escala que otra mira llevan `id` en su nodo (`referencedQuestions`); el resto de los documentos no cambia. Web 1771.
- L11: T3d paso 1: «Mostrar solo si…» en el menú de la pregunta (`TemplateFormConditionBuilder.tsx`). Falta el paso 2: juntar «Elegir y mostrar» con «Elegir una» y quitar «Agregar pregunta» por opción.
- L12: T3d paso 2 hecho: «Elegir y mostrar» sale del menú de tipos (se ve como «Elegir una»; el tipo guardado `opciones` sigue existiendo y «Responde el sistema» en «Elegir una» lo convierte), se quitó «Agregar pregunta» por opción (`TemplateFormShown.tsx` borrado) y las ramas de «Responde el sistema»; las dependencias se arman solo con «Mostrar solo si…». Web 1764.
- L13: T5 cerrado: descripción de la sección (`descripcion` opcional en el esquema, API la manda como `description`, constructor con «Descripción» en el menú de la sección). La mini barra de formato del nombre: el usuario dijo «No, eso no» y queda fuera.
- L14 (2026-12-15, usuario): «ok, si dices que hacen lo mismo con otro nombre hagamos eso entonces, pongamos lo más estándar y lo de responde el sistema quitalo, porque no le veo utilidad»
- L15: «Mostrar solo si…» pasa a llamarse «Lógica» (nombre de OpnForm, HeyForm, Formbricks y SurveyJS). «Responde el sistema» (`segun`, `systemRules.ts`, «Caso de prueba» de «Ver como docente», `TemplateFormRule.tsx`) se quita entero; lo ya guardado con `segun` deja de aplicarse al leerse (queda una pregunta común). Hay 1 plantilla local con `segun`; producción sin revisar, limpieza con confirmación del usuario.
- L16: T8 hecho: «Responde el sistema» quitado de punta a punta (esquema `ajustes.segun`, `systemRules.ts`→`fixedTable.ts`, avisos de tabla, API, borrador y tarjeta, «Caso de prueba» de la vista del docente). Lo ya guardado con `segun` se lee como pregunta común (la clave sobrante se ignora al leer). Shared 430, API 3099, web 1757. Local: 1 plantilla tenía `segun`; producción sin revisar.
- L17 (2026-12-29) — Se quita la regla «Coincide con la expresión regular». En las pruebas en el navegador, un patrón con repeticiones anidadas (`^([A-Za-z]+\s?)+$`) y una respuesta de unas 30 letras dejaba la API sin responder a nadie: la expresión se ejecutaba en el servidor sin límite. Usuario: «Crees que nunca se use?» y, tras ver que ninguna pregunta la usaba (base local y respaldo de producción del 25 de diciembre), «ah ok, entonces quitalo». Las otras seis reglas quedan. Una pregunta guardada con `regla: "patron"` se lee sin regla (`withCurrentShape`); sin eso, el formulario entero no se podría leer. Si se vuelve a pedir, debe llevar un límite de tiempo.
