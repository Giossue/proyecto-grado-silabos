# Asistente del docente con DeepSeek Flash

Corregir las cinco fallas que salieron al probar el asistente con Flash en el navegador (`temp/resultados/pruebas-asistente-flash-2026-12-30.md`) y volver a medir. Rama: main. Pruebas: vitest y las mismas preguntas en una copia aparte. Cierra T6 de `asistente-docente-costo.md` (comparación de modelos).

## Specs

- S1 — Pedido (2026-12-30): «quiero que hagas pruebas con el agente del docente, quiero que hagas pruebas en el navegador, no con api directamente, porfa usalo y asegurate si el modelo de deepseek flash es suficiente», y después «ok arregla todo porfa».
- S2 — Decir que un dato no está en un documento solo después de abrirlo. La ficha se presenta como resumen y la descripción de `leer_documentos` deja de frenar esa consulta.
- S3 — Una columna que se numera sola se explica junto a la tabla: cuenta filas, no se escribe y una fila vale por un solo número. La nota no fija ninguna cantidad de filas: «Enviar» no la exige.
- S4 — Junto a los totales pedidos se dice que cada uno suma las filas y que «Enviar» rechaza el sílabo mientras no se cumplan.
- S5 — En las instrucciones: qué se pregunta con «qué asignaturas tiene como prerrequisito» y a qué se refiere «esa» en una pregunta que sigue a otra.
- S6 — Una respuesta con marcas internas de DeepSeek (`｜DSML｜`) o con el nombre de una herramienta como etiqueta (`<responder>`) nunca llega al docente: se cuenta como respuesta inválida, se cobra y se vuelve a pedir el paso.
- S7 — Sin conexión, la ventana dice que no se pudo enviar y conserva lo escrito.
- S8 — Lo de S3 y S4 va junto al dato y no en las instrucciones: Administración puede cambiarlas, y no deben nombrar campos de una plantilla concreta.
- S9 — Las páginas que DeepSeek pierde al convertir un PDF se detectan al subirlo y se le dan como imagen.
- S10 — La lista inicial de campos marca las tablas con totales sin cumplir.
- S11 — Pedido (2026-12-30): «Claro, ponlo el flash»: de fábrica, DeepSeek Flash en bajo. Lo que Administración ya guardó no cambia.
- S12 — Pedido (2026-12-30): «lo que me preocupa es lo que dices del redondeo, cómo lo resolvemos?». Una escala se lee con las reglas que la acompañan en el documento (redondeo, excepciones), también al calcular una nota.

## Tasks

- [x] T1 (S2–S6, S8–S10) — API e instrucciones, en línea.
- [x] T2 (S7) — ventana del chat, en línea.
- [x] T3 (S1) — las mismas preguntas en el navegador, en una copia, con Flash en bajo y en alto.
- [x] T4 — `temp/sistema.md`, informe y commits.
- [x] T5 (S11) — modelo de fábrica, en línea.
- [x] T6 (S12) — lector, ficha, tablas e instrucciones, y prueba en el navegador.

## Log

- L1 (2026-12-30) — Pedido en S1. Medido antes de cambiar nada: Flash 21 y 20 de 25 preguntas difíciles, V4 Pro 19; con las aclaraciones puestas a mano, 97 de 99.
- L2 (2026-12-30) — Documentación de DeepSeek: no menciona llamadas a herramientas que salen como texto; con el modo pensar no se puede exigir una herramienta. El modo estricto (beta) ya se usa y no lo evita.
- L3 (2026-12-30) — Al repetir las preguntas con S2–S6 (130): 25 de 25 difíciles y 18 de 19 en las que antes fallaban. Salieron tres cosas más. Una vez dijo «puedes enviarlo» sin leer la tabla (S10). Una respuesta fue solo `<responder>`, sin marcas (S6). Y negó el examen complexivo porque a la subida del Proyecto de carrera le faltaban las páginas 8, 9 y 12 (S9): el mismo archivo subido otras dos veces llegó completo. La documentación de DeepSeek no lo advierte ni deja ver lo convertido.
- L4 (2026-12-30) — S9 comprobado con esa misma subida incompleta: detectó las tres páginas, las leyó como imagen y contestó bien.
- L5 (2026-12-30) — Medido con todo lo anterior: difíciles 24 de 25 en bajo y 25 en alto; tablas, envío y preguntas seguidas 19 de 19 en los dos; datos fuera de la ficha 12 de 12 en los dos; generales 73 de 74 en bajo. Mediana de 10 s en los dos. Se queda en bajo.
- L6 (2026-12-30) — De 208 respuestas, 4 llegaron dañadas y S6 las atajó; ninguna se vio.
- L7 (2026-12-30) — La primera nota de S3 ponía de ejemplo «para llegar al 16 hacen falta 16 filas» y el asistente lo presentaba como requisito del envío. Se quitó el número; al repetir 14 preguntas no volvió a pasar.
- L8 (2026-12-30) — S12: la regla está en la página 11, debajo de la tabla, y en la 13 para la recuperación. En 11 pruebas anteriores de la pregunta del 8,7 el asistente la mencionó en 6; el cálculo de la recuperación no la aplicó nunca, tampoco con V4 Pro. Con el arreglo, 17 de 17 en el navegador, incluidas las que no deben redondear.
- L9 (2026-12-30) — Revisión de S9 en las fichas: el cobro de preguntar qué páginas llegaron se tomaba como lectura hecha. Si la lectura fallaba justo después, la ficha podía guardarse sin tablas ni datos por asignatura en vez de reintentarse, y en el consumo salían dos lecturas. Corregido con prueba.
