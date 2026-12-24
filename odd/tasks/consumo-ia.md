# Consumo de la IA en su propia tabla

Objetivo: que «Gasto» diga en qué se va el dinero (chat, documentos, internet) y que ese registro no se pierda al borrar o cambiar un documento.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «ok, ahora quisiera mejorar gasto, quisiera saber como podemos mapear cada uso, con chat y con documentos de apoyo sin necesidad de una columna extra, o si es necesario?». Tras la explicación: «ok y si lo guardamos en una tabla aparte o qué?», «otro nombre para la tabla» y «consumo_ia mejor».
- S2 — Tabla `consumo_ia`: una fila por cada cosa que se paga, con uso, modelo, tokens, costo, persona, carrera, período y a qué respuesta o documento corresponde. Un uso nuevo no pide migración.
- S3 — El costo sale de los JSON («pero no pongas costo usd en el json»). Lo que el chat ya había gastado se pasa a la tabla sin cambiar el total.
- S4 — «Gasto» suma solo esa tabla: agrega «Por uso», que es la vista de entrada, y el saldo de la cuenta de DeepSeek.
- S5 — Las búsquedas en internet también cuentan: 0,75 USD por cada 1000 consultas con resultado.
- S6 — Tablero (2026-12-24), textual: «en gasto sería como graficas, tablas y así, no el mismo diseño como el resto, que muestras una tabla y ya, veamos que librerias importamos para gráficas» y «ok hagamoslo». Recuadros, gráfica por día, en qué se va, quién gasta más y el detalle. Sin buscador ni filtros («Este buscador ya no tiene sentido y mucho menos ese filtro»). Reemplaza la vista «Por uso» de S4.
- S7 — Uso por carrera (2026-12-24), textual: «ahora arreglemos acá, toca mejorar el orden, porque ver una fila por chat es lo peor que podemos hacer», «meejor por carrera creo, cuando le doy click me manda a otra pagina con detalles, similar a como lo hace cuando admin da click en una carrera, ahí si que desgloce cada cosa» y «ya no debe llamarse chats, otra cosa, porque ahí incluirá ya no solo chat». La lista «Chats» pasa a «Uso por carrera»; cada carrera abre su desglose en Resumen, Docentes, Materias y Documentos, y cada docente, lo que preguntó en cada materia.

## Tasks

- [x] T1 (S2, S3) — migración `20261224200000_consumo_ia`, ensayada en una copia y aplicada en local.
- [x] T2 (S2, S3, S5) — guardar lo de cada respuesta y lo de cada lectura de documento.
- [x] T3 (S4) — API y pantalla, con el saldo.
- [x] T4 — revisión independiente (L7).
- [ ] T5 — producción: migración aplicada el 2026-12-24 (L6); el push lo hace el usuario. Una respuesta que se escriba entre la migración y el despliegue deja su costo en el JSON: después del despliegue, buscar `contenido_mensaje ? 'costo_usd'` y pasarla, borrando antes las filas que ya tuviera esa respuesta para no contarla dos veces.
- [x] T6 (S6) — resumen en la API, tablero con Recharts y colores validados.
- [x] T7 (S7) — «Uso por carrera» en la API y en la pantalla; se quitan la lista y la página de un chat.

## Log

- L1 (2026-12-24) — Por qué una tabla y no una columna en `documentos_apoyo`: reemplazar o borrar el documento borraría lo que costó.
- L2 (2026-12-24) — Ensayo en una copia de la base local con una respuesta que abrió PDF: 0,043497 USD antes y después. La copia avisó de 4 mensajes de prueba del 2026-12-19 sin su sesión, solo en local y sin costo; no se tocaron.
- L3 (2026-12-24) — En la copia, con lecturas de carrera, institucional y de una cuenta que ya no existe, los seis grupos suman lo mismo (0,093697 USD) y «Chats» suma solo lo de los chats.
- L4 (2026-12-24) — Cada búsqueda del asistente consulta una vez por cada página confiable, y cada consulta con resultado se cobra. Con las listas largas, internet puede costar más que la propia respuesta. DeepSeek ofrece desde noviembre la búsqueda dentro del propio modelo sin cobrarla aparte (documentación «Search & Fetch», consultada hoy): queda como mejora posible.
- L5 (2026-12-24) — Saldo real leído de la API de DeepSeek; la consulta no cuesta.
- L6 (2026-12-24) — El usuario pidió aplicar la migración en producción («haz la migracion en produccion yo hago push»). El ensayo con el respaldo mostró que sus 6 respuestas, de antes de guardar el costo, sí tenían tokens y modelo, y la migración los habría borrado sin pasarlos. Ahora calcula su costo con el precio del modelo y la hora pico. También se probó con JSON incompletos, un modelo retirado y tokens que no son números.
- L7 (2026-12-24) — Revisión independiente: los totales cuadran en todos los grupos, pero en casos raros un consumo pagado no se anotaba. Corregido: una respuesta que se cierra mientras se prepara, una que se repite tras una caída (se suman las dos) y un documento largo cuando falla una de sus partes. Si anotar el consumo falla, la respuesta ya no se pierde. Se registró la ruta del saldo en `apiRoutes.json`. Sin cambiar: la migración reparte el costo de los PDF como si se hubieran leído con el modelo del chat, y con V4 Pro se leen con Flash; el total es el mismo y ninguna base tenía ese caso.
- L8 (2026-12-24) — El usuario subió el código y pidió borrar los chats y el consumo en producción (3 chats, 12 mensajes, 6 consumos) y en local (7, 28 y 11). En producción, con respaldo; sílabos y usuarios, iguales antes y después.
- L9 (2026-12-24) — Recharts, porque ya venía en el paquete de la UEB y es el que usa shadcn; se descartaron ECharts, Nivo y Tremor por sumar otra librería. Los cuatro tonos se distinguen también con daltonismo (diferencia mínima 14,6); no cumplen el mínimo de color de una paleta de categorías porque el tema oscuro del proyecto no admite azul ni colores sueltos, así que cada uno va siempre con su nombre y su monto.
- L10 (2026-12-24) — Datos de ejemplo en la base local para verlo lleno (`temp/gasto-ejemplo/poner.sql`, identificadores que empiezan por `eeeeeeee-`): se quitan con `quitar.sql` cuando el usuario apruebe la pantalla. La suma de la gráfica es igual al total en los cuatro tramos.
- L11 (2026-12-24) — En la base local, las carreras más «Institucional» suman lo mismo que «Gasto» (1,136612 USD), y los docentes de una carrera suman lo de sus chats. Los chats de una misma materia se leen unidos porque el docente abre varios para lo mismo. No hay migración.
- L12 (2026-12-24) — Los montos pasan de centavos a USD, textual: «no me gusta es que sale como centavos, no podemos mejor poner como es lo estándar? creo que usa USD y si es centavos pone por ejemplo 0.0001».
- L13 (2026-12-24) — Corrección del usuario, textual, con captura de la leyenda de la gráfica: «A veces escribes como niño de 5 años mira esto». Los textos de «Asistente IA» (gasto, uso, configuración, guías y ayudas) pasan a registro institucional: «Lectura de documentos al subirlos» es «Procesamiento de documentos», «PDF que abre el chat» es «Consulta de documentos», «En qué se va» es «Gasto por uso» y «Quién gasta más» es «Mayor gasto». La regla queda en `.claude/rules/interfaz.md`.
