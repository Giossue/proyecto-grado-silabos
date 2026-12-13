Objetivo: corregir los problemas que salieron al repasar el Formulario de la plantilla (tipos de respuesta, «Responde el sistema», condiciones y duplicados), sin perder en silencio lo que arma Administración.
Rama: main (el usuario hace sus commits en main). Entrega: commits por unidad. Pruebas: Vitest (web, shared, api).

## Specs

- S1 — Pedido: «Claro, pero ahora dime, si tienes cuidado con esto de responde el sistema? revisa bien porfa todos los tipos de respuesta y donde aparece y de paso haz una repasada en todo el formulario como tal». Decisión: «Todo (Recomendado)».
- S2 — Quitar una opción que tiene preguntas que se muestran con ella pide confirmar y nombra esas preguntas; al confirmar, sus condiciones se actualizan a la vista en el borrador (pierden esa opción; si no les queda ninguna, dejan de ser condicionadas) y se puede deshacer. Una condición que apunta a una opción que ya no existe se marca en la tarjeta e impide guardar, en vez de borrarse al guardar. Encender «Responde el sistema» cuando eso deja sin opción a preguntas que dependen de ella también pide confirmar.
- S3 — «Más ajustes…» / «Contenido predefinido» no aparece en el Formulario (aplicaba contenidos del formato anterior y la pregunta se perdía al guardar).
- S4 — Cambiar el tipo de respuesta, cuando se pierde algo, pide confirmar y dice qué se pierde: la respuesta del sistema, el texto inicial, el mínimo y el máximo, «Con decimales», las opciones (ya existía) y las condiciones de las preguntas que dependen de ella. Pasar «Elegir y mostrar» con «Responde el sistema» a otro tipo dice que lo responderá el docente.
- S5 — La lista de datos de «Responde el sistema» ofrece solo los datos que el sistema conoce mientras el docente escribe; no los que se llenan al aprobar (fecha de entrega, coordinación, revisión, biblioteca, verificación).
- S6 — «es mayor que» y «es menor que» se ofrecen solo con datos numéricos. El servidor rechaza una regla con un dato que no existe, o con «mayor/menor» sobre un dato que no es numérico.
- S7 — Duplicar una sección: las preguntas condicionadas de la copia dependen de las preguntas de la copia. Duplicar una pregunta que tiene preguntas debajo: la copia va después de ellas, no en medio.
- S8 — Los errores de «Responde el sistema» (dato sin elegir, valor que no es número) se marcan en la tarjeta antes de guardar, y el error del servidor nombra la pregunta.
- S9 — En una tabla de solo texto (que el docente no llena) no aparecen «Obligatoria» ni «Ayuda para el docente».
- S10 — «Ver como docente» deja ver las dos ramas de cada «Responde el sistema» (supuesto: un control de solo esa vista que elige «Se cumple» o «No se cumple» por regla).
- S11 — Documentación (`docs/sistema.md`), ayuda de la pantalla y manuales al día; pruebas por cada regla.

## Tasks

- T1 — S2, S8 — condiciones a salvo y errores de la regla en la tarjeta — delegada (escritor; razón: contexto largo de la sesión) — hecha
- T2 — S3, S4, S9 — menú de la pregunta y cambio de tipo — delegada (mismo escritor, en orden) — hecha
- T3 — S5, S6 — datos y comparaciones de la regla, también en el servidor — delegada (mismo escritor) — hecha salvo la lista de la web en S5 (padre, T7)
- T4 — S7 — duplicar sección y pregunta — delegada (mismo escritor) — hecha
- T5 — S10 — ramas en «Ver como docente» — delegada (mismo escritor) — hecha
- T7 — S5 — la lista de datos de la regla en la web no ofrece los de aprobación — inline — pendiente
- T6 — S11 — documentación, verificación y commits — padre — pendiente

## Log

- L1 (2026-12-12) — «Claro, pero ahora dime, si tienes cuidado con esto de responde el sistema? revisa bien porfa todos los tipos de respuesta y donde aparece y de paso haz una repasada en todo el formulario como tal».
- L2 (2026-12-12) — Revisión de solo lectura (explorador). Correcto: «Responde el sistema» solo en «Elegir y mostrar» (`TemplateFormCard.tsx:166`), se guarda en `ajustes.segun`, el docente nunca la ve ni le impide enviar (`syllabusForm` vía `templateFor`), se imprime la rama que se cumple. Problemas: (1) borrar una opción borra en silencio el `mostrar_si` de las preguntas que dependen (`conditionOfField` en `templateFormJson.ts:44-47`, verificado por el padre; `templateDraftProblems.ts` solo revisa la pregunta de origen); encender la regla con 1 o 3+ opciones las cambia por Sí/No (`TemplateFormCard.tsx:191`); (2) «Contenido predefinido» aplica bloques del formato anterior y la pregunta se pierde al guardar (en la base local no hay ninguno); (3) cambiar el tipo pierde `segun`, `texto_inicial`, mínimo/máximo y decimales sin aviso; (4) la regla ofrece datos `approval.*` que nunca se conocen al escribir (`TemplateFormRule.tsx:121-124`); (5) «mayor/menor» con datos de texto nunca se cumple y el servidor no revisa que el dato exista; (6) duplicar una sección deja las condicionadas atadas a la original (`useTemplateDraft.ts:279`); (7) duplicar una pregunta madre pone la copia en medio (`useTemplateDraft.ts:327`); (8) errores de la regla sin marcar en la tarjeta y el 422 no nombra la pregunta (`templateForm.ts:58`); (9) «Obligatoria»/«Ayuda» en tablas de solo texto; (10) «Ver como docente» muestra una sola rama (`templateReads.ts:63-65`).
- L3 (2026-12-12) — El usuario eligió «Todo (Recomendado)».
- L4 (2026-12-13) — Escritor: T1–T5 hechas con RED/GREEN (pruebas nuevas en `TemplateFormShown`, `TemplateDraftChecks`, `TemplateFormRule`, `TemplateFormTypeChange`, `TemplateFormTableQuestion`, `AdminTemplatePage`, `TemplateFieldConditions`, `useTemplateDraft`, shared `templateForm`/`systemRules`, API `templateFormRoutes`). Quitar una opción con preguntas pide confirmar («Quitar opción») y se deshace con Ctrl+Z; condición rota marcada e impide guardar; cambiar de tipo avisa qué se pierde (`templateTypeChange.ts`); «Contenido predefinido» quitado con su código («Más ajustes…» solo en «Varias respuestas»); «mayor/menor» solo con datos numéricos (`goals`); el servidor rechaza datos que no existen, de aprobación o «mayor/menor» sobre no numéricos, nombrando la pregunta; duplicados correctos (`copyFields`); tablas sin celda del docente sin «Obligatoria»/«Ayuda»; «Ver como docente» con «Se cumple»/«No se cumple» por regla (`decidedForm`). Supuestos del escritor: textos de los diálogos; una tabla nueva sin celdas del docente cuenta como de solo texto; si ya estaba «mayor/menor» y se cambia a un dato no numérico, se marca en la tarjeta. Verificado por el padre: web 1721 verdes. Riesgo: ítem 3 (el servidor rechaza reglas que antes aceptaba).
