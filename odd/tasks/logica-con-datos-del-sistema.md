# Lógica con datos del sistema y repaso de tipos de pregunta

Que «Lógica» también use datos del sistema (por ejemplo, las horas de prácticas de la malla), que «Elegir una» sea un solo tipo que se vea igual en el constructor y en el formulario, y que «Número» lleve mínimo y máximo. Rama: main. Pruebas: vitest en `packages/shared`, `apps/api` y `apps/web`.

## Specs

- S1 — Pedido (2026-12-23, textual): «Una duda, se puede configurar para que sea automático? o sea que no tenga que seleccionar como lo hace ahora […] analizalo» (captura: «¿Tiene horas prácticas?» y las dos tablas de indicadores) y, tras el repaso de tipos, «arregla hasta la 4, no vamos a borrar anda» (puntos 1 a 4 del repaso; «Escala lineal» y «Hora» se quedan).
- S2 — «Lógica» ofrece, además de las preguntas anteriores, los datos del sistema que se conocen mientras el docente escribe. Con un dato numérico se compara con un número (sin dato cuenta como 0, igual que el total de horas); con uno de texto, por su texto. Se combina con reglas sobre preguntas (todas o alguna). Se guarda en `condiciones` como `{ dato, prueba, valor }`.
- S3 — Lo que se oculta por un dato no se pide, no cuenta como pendiente, no lo lee el asistente y no se imprime; es lo mismo en el formulario, la validación al enviar, la vista previa, el Word y el PDF, y el cálculo de sílabos afectados.
- S4 — El servidor rechaza al guardar una regla con un dato que no existe, que se conoce solo al aprobar o que compara como número un texto, y nombra la pregunta.
- S5 — «Elegir una» es un solo tipo. Lo guardado como `opciones` se lee como `desplegable` sin contar como cambio de la plantilla: ningún sílabo enviado o aprobado vuelve a borrador por eso. Sin migración.
- S6 — Las opciones de «Elegir una» van numeradas en el constructor, porque el docente ve una lista desplegable; los círculos daban a entender otra cosa.
- S7 — «Número» lleva «Mínimo» y «Máximo», opcionales; el docente ve el límite y no puede enviar un número fuera de él.
- S8 — No se borra ni se cambia nada de la plantilla guardada: «¿Tiene horas prácticas?» y sus tablas quedan como están hasta que Administración las cambie en el constructor.

- S9 — Pedido (2026-12-23, «ok hazlo» a cuatro propuestas tras armar la sección 8 en el navegador): «Lógica» se llama «Mostrar solo si…»; la lista de preguntas y datos lleva buscador; nada sale en rojo hasta intentar guardar con una regla a medias, y entonces no se guarda y se dice qué falta; toda sección abierta termina con «Agregar» (se había quitado de las que ya tenían preguntas el 2026-12-15, `65684ceb`).

## Tasks

- [x] T1 (S2–S4) — modelo compartido, API y constructor. En línea.
- [x] T2 (S5–S6) — un solo «Elegir una». En línea.
- [x] T3 (S7) — mínimo y máximo de «Número». En línea.
- [x] T4 — ayuda, `temp/sistema.md` y revisión independiente (toca lo guardado y contratos).
- [x] T5 (S9) — en línea.

## Log

- L1 (2026-12-23) — Pedido: ver S1. «Responde el sistema» hacía algo parecido y se quitó el 2026-12-15 («no le veo utilidad», `constructor-mas-completo.md` L14); esto no lo repone: la regla va en la pregunta que se muestra, sin una pregunta de más.
- L2 (2026-12-23) — T1 a T3 hechas. Una regla sobre un dato viaja en los documentos como `response: "sistema:<clave>"` y los dos evaluadores (API y web) empiezan con esos datos como respuestas (`systemAnswers`); en «Ver como docente» valen los de ejemplo de la plantilla. `opciones` se normaliza a `desplegable` al leer (`formQuestionSchema`), también el formulario congelado de cada envío, así que la comparación de sílabos afectados no cambia. Pruebas: shared 481, API 3262, web 1958; `tsc` y eslint sin errores.
- L3 (2026-12-23) — Revisión independiente (solo lectura): sin pérdida de respuestas ni sílabos devueltos por `opciones` → `desplegable`. Corregido lo que encontró: el aviso de una respuesta rechazada se quedaba tras corregirla (`TeacherSyllabusDetailPage.tsx`; ya pasaba con «Respuesta corta»), «Con ejemplo» no ofrecía un valor que ocultara un «menor o igual que», los límites que nadie puede cumplir (negativos o con más de 2 decimales) se leen como sin límite en todas partes, una pregunta con clave `sistema` chocaba con el primer dato, y «Duplicar sección» dejaba las reglas de «Lógica» mirando a la sección original (ya pasaba). Comprobado contra la base local, solo lectura: la plantilla guardada va y vuelve idéntica y las horas de cada sílabo se leen bien. Subir el mínimo de un «Número» quita, al reanudar, las respuestas que ya no caben; se cuenta en la confirmación, igual que al quitar una opción. Las celdas «Número» de una tabla no llevan límites: no se pidió.
- L4 (2026-12-23) — «creale tu porfa […] interactua con el navegador para ver si no es complicado»: la sección 8 de la plantilla local quedó con las dos tablas según «Horas de prácticas (APE)» y sin la pregunta; comprobado en «Ver como docente» y en el PDF con 16 y 0 horas. De ahí salió S9. Una regla en blanco ya no impide guardar las demás ni desaparece al editarlas.
