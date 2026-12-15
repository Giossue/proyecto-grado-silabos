# Constructor del Formulario con la experiencia de Google Forms

Objetivo: que el constructor del formulario de la plantilla (Admin › Plantilla de sílabo › Formulario) se use como Google Forms y Formbricks (tarjeta activa, pie fijo, barra flotante, lógica en una pestaña), sin cambiar el estado ni el modelo de datos. Rama: main (sin push). Corredor de pruebas: vitest (`apps/web`).

## Specs

- S1 — «Tarjeta activa y pie fijo»: solo la pregunta elegida muestra su cuerpo; las demás son una línea (tipo, nombre, «Obligatoria», «Se muestra si…»). Al abrir otra, la anterior se pliega. Pie de la tarjeta con «Obligatoria», «Duplicar» y «Eliminar»; el menú ⋯ conserva ayuda, texto inicial, «Responde el sistema», tablas repetibles y «Más ajustes». El cuerpo sigue montado (oculto) para no romper el foco al guardar. Se conservan los atributos `data-*` y las etiquetas `aria`.
- S2 — «Barra flotante y secciones»: barra vertical junto a la tarjeta activa (agregar pregunta, agregar sección) y «+» entre tarjetas para celular. Sin «Duplicar sección» (el usuario lo quitó el 2026-12-09: «Quitemos la opcion de duplicar seccion…»); sin buscador de tipos (9 tipos; Escala y Hora no se ofrecen a propósito hoy: se pregunta antes de agregarlos).
- S3 — «Lógica en pestaña aparte»: pestaña «Lógica» con el esquema vertical de todo el formulario y la columna «Se muestra si…» (usa `conditionText`/`ruleConditionText`); resumen en una línea en la cabecera de la tarjeta plegada. Solo lectura y «Mostrar siempre»; no se edita el origen (3b queda para después).
- S4 — «Reordenar»: diálogo «Reordenar las secciones» con asas y flechas (usa `moveSection`). Sin librería de arrastre.
- S5 — «Colores»: tarjetas blancas sobre página tintada, con los tokens del formulario del docente; modo oscuro heredado.
- S6 — «Se conserva lo propio»: condiciones, «Responde el sistema», variables, tablas con celdas combinadas, secciones plegables, validación antes de guardar, botón Guardar, deshacer y rehacer, y la vista Documento que comparte el constructor.

Supuestos: el modelo y `useTemplateDraft` no cambian; los cambios de JSON (condiciones con operadores, Y/O, acciones) son una etapa aparte, opcional, con migración y confirmación antes de tocar producción.
Fuera de esta entrega (decidido por el usuario: «Después»): editar la condición desde la pregunta hija (3b), arrastrar tarjetas, vista previa en vivo del formulario del docente, panel «Probar» de fórmulas de tabla, y la etapa «condiciones más completas».

## Tasks

- [x] T1 (S1, S6) — tarjeta activa y pie fijo. En línea. Web 244 archivos / 1755 pruebas pasan, `tsc` y ESLint limpios; en vivo (Chromium aparte, admin): 6 líneas plegadas con ícono, nombre, tipo y «Obligatoria»; la elegida muestra pie con Duplicar, Eliminar, «Obligatoria» y ⋯; condiciones y anidación intactas.
- [x] T2 (S2, S6) — barra flotante y «+» entre tarjetas. En línea. Web 245 archivos / 1759 pruebas pasan, `tsc` limpio; en vivo: barra a 14 px a la derecha de la tarjeta elegida; en 420 px la barra se oculta y quedan 9 «+».
- [~] T3 (descartada) (S3, S6) — pestaña «Lógica» y resumen en la cabecera. En línea.
- [x] T4 (S4) — diálogo «Reordenar las secciones». En línea.
- [x] T5 (S5) — colores (blanco sobre tinte). En línea.
- [x] T6 (todas) — documentación (`docs/sistema.md`, ayuda y tours de «Plantilla de sílabo», esqueletos de carga) y medición en vivo (celular, modo oscuro, vista Documento).

## Log

- L1 (2026-12-15) — «ok, ahora que puedes interactuar, podemos hacer que se parezca a google form nuestro constructor, quiero que lo uses primero el google form, obvio ten en mente lo que tenemos personalizado para que no lo borres, pero si mira como hace las cosas, UI/UX, etc». Luego pidió instalar y probar los mejores constructores de código abierto, y «Quiero ver el plan completo primero».
- L2 (2026-12-15) — Decisiones del usuario: celular «Sí»; colores «Blanco sobre tinte»; lógica «Pestaña aparte»; lo demás «Después». «Sí» a agregar al plan la etapa opcional «condiciones más completas». Pendiente: borrar o no el formulario de prueba de Google (no es parte de esta entrega).
- L3 (2026-12-15) — Mapa del código: solo las secciones se pliegan (`opened`); el menú ⋯ de la tarjeta lleva Obligatoria/Duplicar/Eliminar (`TemplateFormCard.tsx:289-337`); `show_if` es una sola condición `{response, options[]}`; no hay librería de arrastre; ~20 archivos de prueba se apoyan en `data-*`/`aria`. Espejo en Engram: pendiente (herramienta no disponible en esta sesión).
- L4 (2026-12-15) — T1 hecha. `chooseInCardMenu` (ayudante de pruebas) pulsa «Obligatoria», «Duplicar» y «Eliminar» en el pie; 12 pruebas ajustadas a lo nuevo y 5 nuevas en `TemplateFormActiveCard.test.tsx`. El paso «Tipo de respuesta» y «Ajustes» de la guía pasan a un paso «Pregunta» (los controles quedan ocultos en tarjetas plegadas). El esqueleto de carga no cambia (solo dibuja secciones). Riesgo: ninguno (solo presentación; atributos `data-*` y `aria` conservados).
- L5 (2026-12-15) — T2 hecha. Se había propuesto «Duplicar sección» en el menú de la sección, pero una prueba existente recordó que el usuario lo quitó el 2026-12-09 (L24 de `constructor-tipo-formulario.md`): se retiró y no se repone. Tampoco se agregó buscador de tipos ni los tipos Escala/Hora (no se ofrecen hoy). Riesgo: ninguno (solo presentación; el modelo no cambia).

- L7: el usuario descartó la pestaña «Lógica»: la lógica ya se ve en «Ver como docente». T3 revertida (bb8ebe6).

- L8: T4 hecho: diálogo «Reordenar las secciones» (flechas, sin arrastrar), `reorderSections` en un solo paso de deshacer.

- L9: T5 hecho: tarjetas de sección y pregunta en blanco (`oklch(1 0 0)`) sobre la página tintada; modo oscuro sigue `bg-card`. Medido en vivo: página lab(93.6), tarjeta lab(100).

- L10: T6 hecho: ayuda de pantalla `/admin/plantilla-silabo` actualizada; medido en vivo a 420 px (sin desborde, 9 «+», menú de sección con «Reordenar las secciones») y «Documento» sin cambios; suite web 1760/1760. Sin probar: modo oscuro en vivo.
