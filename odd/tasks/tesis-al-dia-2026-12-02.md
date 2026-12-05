# Tesis al día con el sistema (2026-12-02)

Objetivo: corregir en `temp/tesis/proyecto Pintado-Arias - actualizada.docx` el texto que contradice el sistema actual (cambios posteriores al commit `3dd6cc9`, base de la actualización del 2026-11-27). Edición con LibreOffice (flatpak `org.libreoffice.LibreOffice`, UNO), con respaldo previo. `temp/` no está en git. Comprobación: PDF con LibreOffice y comparación de estructura antes/después.

## Specs

- S1 — Pedido del usuario, textual: «puedes corregir eso porfa, usa los comandos de libreoffice para editar». «Eso» es la lista «Texto que contradice el sistema» que el asistente le dio (L2).
- S2 — Apertura: solo Administración abre el proceso de sílabos y al abrirlo cada carrera activa queda abierta; Coordinación ya no abre, pausa ni reanuda la de su carrera; abrir ya no exige el logo de la facultad. Lugares: RF-11, RF-12, HU-10, CU-03, CU-06, 4.1.2.3 (coordinador), 4.3.3.1 (algoritmo), 4.2.3.2 (inicio del coordinador) y todo otro lugar que diga lo mismo.
- S3 — Coordinación no pausa: edita la malla y el proyecto de carrera antes de que Administración abra el proceso y con el proceso abierto. Lugares: CU-05 A2 y otros que digan lo contrario.
- S4 — Corrección con comentarios por campo: Coordinación señala una parte del sílabo y deja comentarios en el campo; basta un comentario o la nota general; el docente ve cada comentario junto a su campo y el número en la pestaña. Lugares: RF-16, CU de la revisión, definición «Comentario de revisión» (4.1.1.3), pantalla de revisión (4.2.3.2).
- S5 — Firma: ya no se exige que el titular del certificado coincida con la cuenta. Lugares: CU-08 A4 y párrafo de 2.4.4.
- S6 — RF-23 accesibilidad: panel con atajos, temas y lectura en voz alta (según el sistema actual).
- S7 — RF-24 y CU-16 asistente del docente: conoce la malla y los prerrequisitos, busca en los documentos de apoyo (texto extraído, con OCR de respaldo), sin límite diario, «Nuevo chat».
- S8 — Plantilla: editor por bloques (no «tipo Word»), campus como lista para elegir, objetivos y resultados uno por entrada, punto 9 como tabla repetible, correquisitos desde la plantilla, banco de opciones de la carrera.
- S9 — RF-01 Keycloak: describir el ingreso como está hoy (confirmar en el código antes de redactar).
- S10 — Malla y carrera: la modalidad está en la malla; los ciclos, según el sistema actual.
- S11 — Límites (plan del 2026-11-27): describir el sistema actual sin narrar versiones anteriores; no tocar fechas, cronograma, XP, iteraciones, mediciones, ER, diccionario, capturas ni resultados de pruebas; no inventar referencias; frases cortas y fáciles.
- S12 — Pedido del usuario, textual: «hazlo entonces», sobre la lista de L5.
- S13 — Firma del docente: envía sin firmar y firma al final («Firmar y finalizar»); Coordinación elige a dónde va el reenvío. Lugares: RF-20, HU-13, CU-08, CU-10, CU-14, algoritmo (4.3.3.1), Tabla 17, perfil del docente (Tabla 9), 2.3 y alcance.
- S14 — Reiniciar un sílabo lo devuelve a borrador con su contenido (RF-18, Tabla 6, CU-13).
- S15 — La plantilla no tiene límites de caracteres configurables (RF-08, CU-04 paso 4 y A3, 2.3.3, algoritmo, alcance).
- S16 — El texto que pone Coordinación llega editable al docente por omisión (2.3.4, poscondición de CU-05).
- S17 — Sin modo oscuro (RNF-10).
- S18 — Tabla 20 sin la prueba del titular del certificado (solo la descripción, sin inventar resultados); Figuras 6 y 29 corregidas y, por la firma al final, Figuras 11 y 20; redibujar desde `temp/tesis/diagramas/actualizados-2026-11-27/` y reemplazar la imagen.
- S19 — Pedido del usuario, textual: «1. Pues toca actualizar segun el sistema actual / 2. Pues de nuevo, toca actualizar / Si necesitas capturas ahi saca de chrome devtools las que quieras».
- S20 — Reiniciar (S14): el sistema actual (`restartSyllabus`) borra el sílabo con lo escrito y crea uno nuevo para el mismo paralelo; el docente recibe «Se borró lo que había escrito; complételo de nuevo». La tesis queda así (RF-18, Tabla 6, CU-13). El diálogo de Coordinación y `docs/sistema.md`, que decían «vuelve a borrador con su contenido», se corrigen en el código.
- S21 — Coordinación ya no llena campos del sílabo: «¿Quién lo llena?» solo ofrece «Nadie (texto fijo)» y «Docente»; «Proyecto de carrera» es el banco de opciones y los documentos de apoyo. Corregir 2.3.3, 2.3.4, alcance, Tabla 6, RF-08, RF-09, Tabla 17, CU-05, Figura 6 y lo cambiado en S16, y todo otro lugar con la ficha que llena Coordinación.
- S22 — Capturas (Figuras 21 a 28) rehechas desde la app local con los navegadores Chrome DevTools por rol, con el diseño actual.
- S23 — Pedido del usuario, textual: «ah y toca añadir un apartado de pruebas y de historias de usuario, según @temp/tesis/referencias donde debería ir eso @temp/normas-tesis». Respuestas: «1. Tendría que añadirlos / 2. Pues si pero luego» y «la unica con riesgo bajo es el login / y pon que ambos hicimos, y en promedio ponle unos 3 a 5 días».
- S24 — Historias de usuario como fichas XP (formato de ref-1, Tablas 6 a 14): nuevo 4.1.3.2 «Historias de usuario» después de 4.1.3.1 (RNF e RI pasan a 4.1.3.3 y 4.1.3.4); la Tabla 11 queda como resumen. Campos: número y nombre, usuario (rol), prioridad en negocio (la del RF), riesgo en desarrollo, estimación en días, iteración (Tabla 4; HU-18 y HU-19 «No consta en la Tabla 4»), programadores «Josué Pintado y Domenica Arias», descripción y criterios de aceptación según el sistema actual. Riesgo: bajo solo HU-01; alto lo nuevo o externo que podía fallar (firma electrónica, PDF con sellos, IA: HU-07, HU-13, HU-14, HU-15, HU-16, HU-18); medio el resto. Estimación entre 3 y 5 días (bajo 3, medio 3–4, alto 5), coherente con la Figura A1 (cronograma).
- S25 — Pruebas de aceptación por historia en 4.4: casos (criterio, pasos, resultado esperado) en 4.4.3 y resultado real (cumple / no cumple) en 4.4.5, ejecutados sobre el sistema actual en local (navegadores por rol o pruebas E2E). Sin inventar resultados.
- S26 — Renumerar tablas y sus menciones en el texto y en el índice de tablas (los números están escritos a mano).
- S27 — Pedido del usuario, textual: «Pero se supone que eso ya debía de estar... Haz el favor de arreglarlo entonces». La tesis entera debe describir el sistema actual (docs/sistema.md y el código mandan). Se cambia todo texto que hoy no es cierto, sin tocar fechas del cronograma, registros de iteraciones XP, cifras medidas ni resultados de pruebas. Si una cifra medida es de una pantalla que ya no existe, se avisa al autor en vez de inventar.
- S28 — Ficha por asignatura: el resumen (y abstract), la introducción, el objetivo específico, la Tabla 4, el modelo de datos (`valores_campo`, según el esquema actual), la tabla de pruebas (antes Tabla 20, ahora 39), la de Lighthouse, el Anexo D, las conclusiones y las recomendaciones dejan de hablar de la ficha que llenaba Coordinación (S21).
- S29 — Nombres: el título de la Figura 28 y 4.2.3.2 usan «Periodos académicos» (nombre de la pantalla) y la lista de pasos del botón flotante en vez de «Convocatorias» y «Antes de empezar». Lo que se abre, pausa o reanuda es el «proceso de sílabos», no el periodo académico.
- S30 — Figura 24 rehecha con la cabecera corregida (el título ya no tapa la etiqueta).
- S31 — Documentos de apoyo: decir que Coordinación decide con «Lo lee la IA» si el asistente del docente usa cada documento.
- S32 — Cifras medidas en la versión anterior (Laravel). Respuesta del usuario: «Volver a medir (Recomendado)» — «Corro las pruebas, la cobertura y Lighthouse en la app actual y pongo los números nuevos en la tesis.» Abarca las «1851 pruebas» y «42 E2E» (resumen, abstract, resumen en kichwa y 4.4), la Tabla 43 (entorno), las Tablas 44, 45 y 49, 4.4.6–4.4.8, las filas de Lighthouse, los casos CP-04, CP-05, CP-12, CP-14 y CP-15 de la Tabla 41, la lista del Anexo D, las «151 operaciones» de la conclusión 3, la fila «Software libre» del presupuesto, las entradas de la bibliografía según lo que cite el texto y la recomendación de ampliar las E2E. Todo número nuevo sale de una medición real hecha en local y queda registrado.
- S33 — Las Figuras 9 (clases) y 16–19 (entidad-relación) muestran el modelo actual (`schema.prisma`), con el mismo estilo y herramienta que las anteriores; su texto directo (títulos y párrafo de 4.2.2.6) dice lo mismo que la figura.
- S34 — Después de los arreglos de la app (T6 y T7 de `odd/tasks/defectos-pruebas-aceptacion.md`) se vuelven a medir las E2E, Lighthouse y ESLint, y se repiten con la app actual la prueba de carga (4.4.6, Tabla 47) y OWASP ZAP (4.4.7, Tabla 49, Figura 34, Anexo D punto 2), con el mismo método que describe la tesis. Respuestas del usuario: «Arreglarlas y medir (Recomendado)», «Arreglar y volver a medir (Recomendado)», «Repetirlas (Recomendado)».
- S35 — Usuario: «me dijeron que no pongamos eso nomás» (sobre la carta de aceptación). Quitar el Anexo C «Carta de aceptación de la organización» y cambiar la letra de los anexos siguientes: D→C, E→D, F→E, G→F, H→G, I→H. También cambian sus menciones en el texto y las tablas y figuras del Anexo F, que pasan a E (36 referencias «F#»).
- S36 — Normas (auditoría de L21). Usuario: «si, arregla todo lo que puedas porfa / el de director sería Ing». Se arregla, según 4.h, 4.g, 4.d y APA 7:
  - (a) cursiva APA en las 51 referencias;
  - (b) Figuras 9 y 17–19 legibles impresas: se dividen en más figuras con la misma herramienta y el mismo estilo, y van en el capítulo 4 en lugar de las cuatro actuales (31 figuras con letra impresa de 7 pt o más, según `temp/tesis/figuras/2026-12-03b/plan.md`). Usuario: «En el capítulo 4 (Recomendado)». La Figura 16 queda completa y con todos sus atributos por decisión del 2026-11-19 («quiero que lo pongas completo, así me pidieron; así no se vea»);
  - (c) la fila de encabezado se repite en las tablas que pasan de página;
  - (d) en las notas de tabla, cursiva solo en «Nota.»; «Nota.» en cursiva en la Figura 33; «Fragmento 1–3» pasan a ser figuras APA e índice; «(IEEE, 1998)»; «sección Bibliografía»; celdas estrechas de la Tabla 1 a la izquierda;
  - (e) 4.4.6 y 4.4.7 en el nivel 3;
  - (f) resumen y abstract de 250 palabras o menos (después de las cifras de T10); 4 palabras clave (se quita «Universidad Estatal de Bolívar»); antecedentes de Llumitaxi y Meza Luque de 250 palabras o menos;
  - (g) la introducción empieza nombrando el tema; la justificación dice cómo se desarrolla (XP) y quiénes usan el sistema; «País: Ecuador» en el georreferencial;
  - (h) portada: «DIRECTOR: ING. PAUL ALEXANDER GUARANGA ROCHINA», universidad a 14 pt y bloques repartidos como el modelo 4.d;
  - (i) arreglos menores de la auditoría que no inventan datos: redacción de 3.8, fuentes primarias y secundarias y una fila de auditorías no funcionales en la Tabla 5, `herramientas/pdf-final.sh` con el archivo actual.
  - No se hace (lo hace el autor): bibliografía reciente al 70 %, comparación con otros estudios, población en números, instrumentos, certificados, kichwa.
- S37 — El diagrama de clases completo vuelve a estar, antes de sus seis partes, como el entidad-relación (Figura 21 completo y luego sus partes). Imagen: `temp/tesis/figuras/2026-12-03/figura-09-clases.png` (la Figura 9 anterior). Usuario: «y si, el diagrama de clases ponlo completo antes».
- S38 — Prueba de usabilidad con 3 docentes el lunes 30 de noviembre de 2026 («este lunes que pasó»), con sus observaciones y los cambios hechos. No se inventan cifras (tiempos, SUS): se informa lo que pasó. Cada «cambio realizado» se comprueba en el sistema actual; lo que no esté hecho se dice así. Se quitan las frases que dicen que la usabilidad está pendiente o prevista para un piloto. Texto del usuario, literal, en L31.

## Tasks

- [x] T1 (S2–S11; ruta: escritor delegado, motivo: respaldo de contexto del padre) — respaldo, edición con LibreOffice, registro `temp/tesis/cambios/cambios-2026-12-02.md`, comprobación con PDF.
- [x] T2 (S12–S13, S15–S18; S14 resuelto en S20; ruta: escritor delegado, motivo: respaldo de contexto del padre) — mismo método que T1 sobre el documento resultante de T1.
- [x] T3a (S20, padre, inline) — diálogo de reinicio y `docs/sistema.md` dicen lo que hace el código; prueba en `CoordinationReviewDetailPage.test.tsx` (27 pasan).
- [x] T4 (S23–S26; ruta: escritor delegado, motivo: respaldo de contexto del padre). Hecho salvo correr las pruebas de aceptación: Tabla 46 queda en «Pendiente». Tesis SHA-1 a104c85c, 70 tablas, Tablas 1–49 en orden, 211 páginas en el PDF.
- [x] T3 (S19–S21; S22 solo Figura 21, sesiones vencidas; ruta: escritor delegado, motivo: respaldo de contexto del padre) — texto de S20 y S21 y capturas de S22 en la tesis.
- [x] T5 (S22 Figuras 22–28 y S24 resultados de la Tabla 46; ruta: escritor delegado, motivo: respaldo de contexto del padre y muchas acciones de navegador) — PA-01 a PA-19 «Cumple», observados en la app local; Figuras 22–28 rehechas. Tesis SHA-1 b4588264, 70 tablas, 36 dibujos, 211 páginas.
- [ ] T6 (S27–S31; ruta: escritor delegado, motivo: respaldo de contexto del padre) — ronda completa de texto, la Figura 24 y la mención del interruptor de la IA. Texto hecho (S27–S29, S31): 77 cambios, tesis SHA-1 fa47edd8, 70 tablas, 36 dibujos, Tablas 1–49, 211 páginas; respaldo «(4)» = b4588264; script `actualizar-2026-12-03-d.sh`. Falta S30 (Figura 24).
- [x] T7 (S30; ruta: escritor delegado, motivo: unidades en paralelo y muchas acciones de navegador) — recorrido en la app local y nueva `24-revision-coordinacion.png` (2880×1800, SHA-1 2d9ed497); el padre la puso con `actualizar-2026-12-03-c.sh --guardar` tras el respaldo «(5)» (fa47edd8). Tesis SHA-1 3d222701: solo cambió esa imagen; texto idéntico, 70 tablas, 36 dibujos, 211 páginas.
- [x] T8 (S33; ruta: escritor delegado, motivo: unidades en paralelo) — Figuras 9 y 16–19 redibujadas desde `schema.prisma` con las herramientas de antes (`diagramas/render.mjs` con Pele, `diagramas/er`); fuentes y `generar.sh` en `temp/tesis/figuras/2026-12-03/`. El padre guardó `actualizar-2026-12-03-e.sh --guardar` tras el respaldo «(6)» (3d222701). Tesis SHA-1 8e4bdac7: 5 imágenes nuevas, 6 reemplazos de texto esperados, 70 tablas, 36 dibujos, 211 páginas, Tabla 46 sin cambios.
- [ ] T9 (S32; ruta: escritor delegado, motivo: respaldo de contexto del padre) — mediciones con la app local y `actualizar-2026-12-03-f.sh`. El padre lo guardó tras el respaldo «(7)» (8e4bdac7). Tesis SHA-1 828d64d0: 70 tablas, 36 dibujos, Tablas 1–49, 19 «Cumple», 211 páginas, ningún título cambió de página. Evidencias en `temp/tesis/mediciones/2026-12-03/`. Pendiente: E2E, prueba de carga (4.4.6, Tabla 47) y ZAP (4.4.7, Tabla 49, Figura 34).
- [ ] T10 (S34; ruta: escritor delegado, motivo: respaldo de contexto del padre) — medido todo; `-g` guardado (respaldo (8), SHA-1 828d64d0 → 935d0bf1): E2E 83, pruebas 5039, ESLint 0, Lighthouse (accesibilidad 100 en 10 de 11), carga (p95 más alto 1,44 s, 17 373 peticiones sin errores). Falta ZAP: se repite sin salir del equipo después de T9–T11 de `odd/tasks/defectos-pruebas-aceptacion.md`, y su texto va en un script aparte después de `-h`.
- [x] T11 (S35; ruta: dentro de T13) — el `-h` de T13 quita el Anexo C y cambia las letras (D→C … I→H, 36 «Tabla F#» → «Tabla E#»); se cierra al guardar `-h`.
- [x] T12 (S36 b; ruta: escritor delegado, motivo: unidades en paralelo con T13) — solo imágenes: Figuras 9 y 17–19 divididas y legibles, sin tocar la tesis. Hecho: 31 figuras de 7,04 a 11,94 pt en `temp/tesis/figuras/2026-12-03b/`; `generar.sh` sin errores. Risk: none.
- [x] T13 (S35, S36; ruta: escritor delegado, motivo: unidades en paralelo con T12 y respaldo de contexto del padre) — ronda de normas `actualizar-2026-12-03-h.sh`: preparada, `--dry` y `--noop` sin fallos (Figuras 34 → 64, Tablas 70 → 69, anexos A–H, 243 páginas con `--er-despues`); guardada a las 10:55 con `--er-despues` y respaldo (9): SHA-1 935d0bf1 → 23650ccb, 243 páginas, Figuras 1–64, Tablas 1–49 (69 tablas), anexos A–H; las cifras de `-g` se conservan. Risk: none (solo la tesis, con respaldo).
- [x] T14 (S37; ruta: escritor delegado, motivo: respaldo de contexto del padre) — `actualizar-2026-12-03-j.{sh,py}`: figura completa de clases antes de las partes, renumeración de figuras y menciones; se guarda después de `-i` (ZAP).
- [x] T15 (S38; ruta: explorador para comprobar cada observación, luego el padre en línea por pedido del usuario, L32) — `actualizar-2026-12-03-k.py` (lxml, sin LibreOffice): 4.4.8 «Prueba de usabilidad con docentes» con Tabla 50 = las 36 observaciones que están en el sistema (las 5 que no están —Gemini, APE, pegar por columnas, estudiantes invitados, tabla del punto 9 más pequeña— no se listan, L34); cierre pasa a 4.4.9; frases de «pendiente/piloto» reescritas (Resumen 245 palabras, Abstract 227). Respaldos (12)–(15); thesis SHA-1 d0cac687, PDF 248 páginas; números del índice copiados del PDF con `numeros-desde-pdf.py` (257 entradas, 0 sin coincidencia).
- [x] T16 (revisión de coherencia; ruta: dos exploradores de solo lectura en paralelo para revisar 248 páginas, luego el padre en línea) — `actualizar-2026-12-03-m.py` (lxml): 7 párrafos (recomendación del proveedor de IA, conclusión del primer objetivo, 1.3 en presente y sin «piloto», perfil docente marcado como retirado en dos filas, Redis «7 o superior»). Respaldo (19) = f86baa0a; tesis 155e2417 con los números del índice copiados del PDF nuevo (`numeros-desde-pdf.py`, 1 cambio), copiada también al Escritorio; PDF nuevo de 249 páginas (b9057aff) reemplaza al de las 11:19. Quedan a cargo del autor: anexos G y H, certificado de validación, derechos de autor y el kichwa.
- [x] T17 (detalles de la revisión; ruta: padre en línea) — `actualizar-2026-12-03-n.py`: 4.3 cita las Figuras 49–56 en orden; RF-08 incluye el asistente de IA de la plantilla y HU-07 apunta a RF-08 (Media). Respaldo (20) = 155e2417; tesis 994a0716 (índice sin cambios), copiada al Escritorio; PDF 249 páginas (f05667de).
- [x] T18 (CU-06; ruta: padre en línea) — `actualizar-2026-12-03-o.py`: «Abrir convocatoria» → «Abrir el proceso de sílabos» (Tabla 34, Tabla E6 y su entrada) y «configuración, convocatoria y elaboración» → «configuración, proceso de sílabos y elaboración» (Figura 6, su entrada y P676); Figura 6 redibujada con `render.mjs` (la fuente anterior da la misma imagen byte a byte), fuente en `diagramas/actualizados-2026-12-03/`. Respaldo (21) = 994a0716; tesis 50c303f6 (índice sin cambios), copiada al Escritorio; PDF 249 páginas (807288ec), Figura 6 revisada en la página 104.

## Log

- L1 (2026-12-02) — Pedido: «puedes corregir eso porfa, usa los comandos de libreoffice para editar».
- L2 (2026-12-02) — Lista que el usuario aprobó: apertura (RF-12, HU-10, CU-06; RF-11 y CU-03 logo; 4.1.2.3; 4.3.3.1; 4.2.3.2); Coordinación ya no pausa (CU-05 A2); corrección con comentarios por campo (RF-16, revisión, 4.1.1.3, 4.2.3.2); firma sin coincidencia del titular (CU-08 A4, 2.4.4); RF-23 accesibilidad; RF-24 y CU-16 asistente; editor de plantilla por bloques y cambios de la plantilla (campus, objetivos y resultados en lista, punto 9, correquisitos, banco de opciones); RF-01 Keycloak; modalidad y ciclos. Quedan fuera (esperan): ER y diccionario, capturas, pruebas y mediciones, conclusiones, resúmenes, índices y manuales.
- L3 (2026-12-02) — T1 hecho con LibreOffice 26.8 (flatpak, macro Python; filtro «Office Open XML Text» para mantener el modo de compatibilidad 15). 52 reemplazos y 3 párrafos nuevos; script `temp/tesis/herramientas/actualizar-2026-12-02.sh` (parte del respaldo; `--dry`, `--noop`, `--guardar`); registro `temp/tesis/cambios/cambios-2026-12-02.md`. Ida y vuelta sin cambios: mismo texto, 49 tablas, 36 imágenes, 4 secciones, 249 enlaces, 322 marcadores, 208 campos, 183 páginas; final 185 páginas. Los números de página de los índices quedan con la paginación de LibreOffice (F9 en Word). Padre: ZIP íntegro, 2622 párrafos, 49 tablas, 36 dibujos.
- L4 (2026-12-02) — Fuera de la lista aprobada y también desactualizado (sin tocar): firma del docente al final («Firmar y finalizar») y destino del reenvío; reiniciar devuelve a borrador; ya no hay límites de caracteres configurables; texto de Coordinación editable por omisión; modo oscuro oculto (RNF-10); Tabla 20 y Figuras 6 y 29.
- L5 (2026-12-02) — Lista propuesta al usuario: firma del docente al final y destino del reenvío; reiniciar devuelve a borrador; sin límites de caracteres; texto de Coordinación editable por omisión; sin modo oscuro (RNF-10); Tabla 20; Figuras 6 y 29 (y 11 y 20 por la firma). Usuario: «hazlo entonces».
- L6 (2026-12-02) — T2 hecho: 47 reemplazos, 2 celdas, 1 párrafo (paso 13 del algoritmo); 8 figuras rehechas (6, 10, 11, 13, 14, 15, 29, 30) en `temp/tesis/diagramas/actualizados-2026-12-02/`; script `temp/tesis/herramientas/actualizar-2026-12-02-b.sh`; respaldo `(2)`. Resultado: 49 tablas, 36 dibujos, 2623 párrafos, 186 páginas en LibreOffice. S14 sin cambiar: el código (`restartSyllabus`, `workflowMessages.ts` «Se borró lo que había escrito») contradice `docs/sistema.md` («vuelve a borrador con su contenido»). Hallazgo: desde 076aa75 «¿Quién lo llena?» solo ofrece «Nadie (texto fijo)» y «Docente»; la tesis aún describe una ficha que llena Coordinación (2.3.3, 2.3.4, alcance, Tabla 6, RF-08, RF-09, Tabla 17, CU-05, Figura 6). Quedan Tabla 20 y Tabla 4 con «límites de caracteres» y casos CP-14/CP-15 (pruebas, no se tocan).
- L7 (2026-12-03) — Usuario: «1. Pues toca actualizar segun el sistema actual / 2. Pues de nuevo, toca actualizar / Si necesitas capturas ahi saca de chrome devtools las que quieras». El código reinicia borrando y creando uno nuevo (el diálogo, agregado en 48c1d6f, decía lo contrario).
- L8 (2026-12-03) — Referencias: ref-1 pone una ficha por historia en 4.1 y pruebas por módulo con «Cumplimiento Sí/No» en 4.4; ref-2 «4.1.1 Historia de usuario» y «4.3.1 Pruebas unitarias / 4.3.2 Pruebas del sistema»; ref-3 «4.2.3 Historias de usuario» y «4.8.1 Pruebas funcionales». Norma 4.g: el Capítulo IV varía según la metodología (planificación, SRS, plan de pruebas). Cronograma (Figura A1): iteraciones de 8 a 27 días; 3–5 días por historia entran.
- L9 (2026-12-03) — T3 hecho: CU-13 (pasos 2 y 4), 2.3.3, 2.3.4 → «Banco de opciones de la carrera», alcance, Tablas 6, 9, 15, 17, 18, RF-08, RF-09, RF-13, HU-08, HU-11, CU-04, CU-05 («Gestionar proyecto de carrera»), CU-07; Figuras 6, 15 y 29 rehechas; Figura 21 nueva (ingreso). Figuras 22–28 pendientes: las cuatro sesiones locales vencieron. Script `temp/tesis/herramientas/actualizar-2026-12-03.sh`; registro `temp/tesis/cambios/cambios-2026-12-03.md`; respaldo `respaldos/… antes de actualizar 2026-12-03.docx`. Pendientes fuera de alcance: resumen, introducción, un objetivo específico, Tabla 4, ER `valores_campo`, Tabla 20, Lighthouse, Anexo D, conclusiones y recomendaciones aún nombran la ficha; `docs/sistema.md` se contradice sobre el proyecto de carrera por materia.
- L10 (2026-12-03) — T4 hecho. Nuevo 4.1.3.2 «Historias de usuario»: Tabla 11 y 19 fichas (Tablas 12–30), con programadores «Josué Pintado y Domenica Arias», estimación de 3 a 5 días según el riesgo (HU-01 bajo, 3 días) y 77 días en total. Tabla 42 «Casos de prueba de aceptación» (PA-01 a PA-19, en 4.4.3) y Tabla 46 de resultados (4.4.5, todo «Pendiente»). Una fila nueva en la Tabla 39 (antes 20). Renumeradas las tablas 12–28 y corregida la cita «(Tabla 12)» → «(Tabla 11)». Respaldo «… antes de actualizar 2026-12-03 (2).docx»; script `actualizar-2026-12-03-b.sh` (con `--resultados resultados.json` llena la Tabla 46). Para confirmar con el autor: estimaciones; prioridad Alta en HU-13 a HU-15; iteración de HU-18 y HU-19 «No consta»; fila nueva de la Tabla 39. PA-07 y PA-18 necesitan proveedor de IA, y PA-13 y PA-16 un certificado de prueba. Siguiente paso: correr las pruebas en la app local (hace falta la contraseña de prueba) y las Figuras 22–28.
- L11 (2026-12-03) — El usuario dio la contraseña de las cuentas de prueba locales (no se guarda en ningún archivo). Empieza T5.
- L12 (2026-12-03) — T5 hecho. Respaldo «… antes de actualizar 2026-12-03 (3).docx»; script `actualizar-2026-12-03-c.sh` (figuras) y `-b.sh --resultados` (Tabla 46); registro «Quinta ronda» en `cambios-2026-12-03.md`. La Figura 26 es ahora un recorte de los tres sellos del PDF, de 6,6 cm de alto. Defectos de la app vistos, sin arreglar: (1) en «Vista previa», «Enviar» con un campo obligatorio vacío no muestra aviso; (2) a 1440 px el título «Sílabos UEB» se monta sobre la etiqueta de la cabecera (se ve en la Figura 24); (3) guardar la plantilla quita el espacio después de «Fecha de entrega:» y «Fecha de revisión:» (probable regresión; la plantilla local quedó así); (4) la ayuda que agrega el asistente de la plantilla no se ve en «Ver como docente»; (5) al cancelar el cambio de docente, la fila sigue mostrando al docente nuevo. Para el autor: el título de la Figura 28 y el texto de 4.2.3.2 dicen «Convocatorias» y «Antes de empezar», pero la app dice «Periodos académicos» y el botón flotante es la lista de pasos.
- L13 (2026-12-03) — Usuario: «Pero se supone que eso ya debía de estar... Haz el favor de arreglarlo entonces». Se quitan los límites de S11 para el texto que ya no es cierto (S27).
- L14 (2026-12-03) — T6, texto hecho. Resumen, abstract y conclusiones con Next.js, NestJS y PostgreSQL; «proceso de sílabos» en lugar de convocatoria o periodo; Tabla 35 según `schema.prisma`; Figura 28 y 4.2.3.2 con «Periodos académicos» y la lista de pasos; CU-01 con Keycloak; frase de «Lo lee la IA» en la Tabla 36 y en CU-16. Se dejan a propósito los nombres que salen en las imágenes, los registros de iteraciones y reuniones, las tablas `convocatorias_*` del esquema y las cifras medidas. Comprobación del padre: SHA-1 fa47edd8 y respaldo (4) b4588264, 70 tablas, 36 dibujos, Tablas 1–49. Figura 24 sin rehacer: en la base local ya no hay ningún sílabo en revisión de Coordinación, y rehacerla cambia datos locales (enviar, firmar en Biblioteca con el certificado de prueba, pedir corrección y reenviar). Sigue con datos medidos en la versión Laravel: 1851 pruebas y 42 E2E (resumen, abstract, resumen en kichwa, 4.4), entorno de pruebas con PHP (Tabla 43), Tablas 44, 45 y 49, Lighthouse y la fila «Software libre» del presupuesto (PHP, Laravel, Vue); la bibliografía conserva Laravel y Vue.js. Figuras 9 y 16–19 muestran el esquema anterior. El autor confirma el cambio del objetivo 2 (1.4.2), el resumen en kichwa y las notas de la Tabla 4. Defecto de la app, sin tocar: el paso de plantilla de la lista de inicio (`TEMPLATE_HINT`, `apps/api/src/server/dashboard/setupChecklist.ts:43`) todavía dice «Docente, Coordinación o Institucional».
- L15 (2026-12-03) — Respuestas del usuario. Cifras viejas: «Volver a medir (Recomendado)». Figura 24: «Rehacerla (Recomendado)» («Hago ese recorrido en la app local; Álgebra lineal A queda en revisión de Coordinación.»). App: «Arreglar los dos (Recomendado)» (textos de «Código» y el paso de plantilla; van en `odd/tasks/defectos-pruebas-aceptacion.md`). Las Figuras 9 y 16–19 entran por S27 (la tesis entera al día).
- L16 (2026-12-03) — T7 hecho. Álgebra lineal A pasó por envío, firma de Biblioteca con el certificado de prueba, corrección pedida sobre el objetivo específico 4 («Volver directamente a Coordinación») y reenvío. Queda en revisión de Coordinación, versión 2, sin aprobar. La cabecera ya no se monta: hay 9 px entre el título y «28 días». La imagen anterior se guardó como `24-revision-coordinacion-antes.png`. T9 empezó: mide con la app local y prepara `actualizar-2026-12-03-f.sh` sin guardarlo. El padre guarda primero `-e` (T8) y después `-f`.
- L17 (2026-12-03) — T8 hecho.
  - Figura 9: de 18 a 22 clases. Salen las clases de IA de la plantilla; entran Malla, ConvocatoriaUniversidad, OpcionBancoCarrera, SesionIa, MensajeIa y FragmentoDocumentoApoyo.
  - Figura 16: de 31 a 36 entidades.
  - El área 2 se llama «plantilla y proceso de sílabos»: el pie de la Figura 18, su entrada en el índice y 4.2.2.6.
  - En la Tabla 35 se agrega `fragmentos_documento_apoyo`.
  - En la Figura 18 el ancho baja de 21,25 a 14,67 cm para no pasar el alto de la página horizontal.
  - Se quitó la frase sobre lo que no se dibuja, porque costaba una página.
  - Las corridas de LibreOffice en flatpak no se pueden hacer en paralelo.
- L18 (2026-12-03) — T9 guardado.
  - Pruebas: 5028 automáticas (api 3101, web 1716, shared 211) en el resumen, el abstract, el resumen en kichwa, 4.4 y la Tabla 44.
  - Tabla 43: el entorno actual.
  - Tabla 45: módulos del API.
  - 4.4.8: tsc limpio; ESLint con 17 errores y 2 advertencias.
  - Lighthouse: accesibilidad 100 en 3 de 11 pantallas y entre 91 y 97 en las demás, con tres pantallas reemplazadas.
  - Tabla 41: CP-04, 05, 12, 14 y 15 observados de nuevo.
  - Anexo D, presupuesto y bibliografía al día (sin Laravel ni PHP; nuevas NestJS, Prisma y React).
  - La recomendación sobre las E2E y las «177 rutas y 203 operaciones» de las pruebas de contrato y la conclusión 3, también al día.
  - Sin medir:
    - E2E: corridas según AGENTS.md, dan 4 aprobadas, 2 fallidas y 77 sin correr. La preparación busca la tarjeta «Software · SW-8» y espera `/rol` para teacher2. Siguen las «42 E2E» y «Todas aprueban».
    - Prueba de carga con nginx y php-fpm.
    - ZAP, que sigue con las «151 operaciones» y X-Powered-By de PHP.
  - Defectos de la app vistos:
    - contraste de «28 días» de 4,43:1;
    - salto de nivel de encabezado en «Mis sílabos»;
    - una pestaña del editor que apunta a un panel que no existe;
    - el build de producción local sin cabeceras de seguridad y con `X-Powered-By: Next.js`;
    - `docs/sistema.md` dice 188 endpoints, frente a 177 rutas en `apiRoutes.json` y 203 operaciones OpenAPI.
  - Servicios activos al final.
- L19 (2026-12-03) — Usuario: E2E «Arreglarlas y medir (Recomendado)»; detalles de la app «Arreglar y volver a medir (Recomendado)»; carga y ZAP «Repetirlas (Recomendado)».
- L20 (2026-12-03) — T10, preparación hecha.
  - Método anterior: generador propio en Node (`temp/tesis/rendimiento/04-carga.mjs`); 60 docentes y 5 sesiones de Coordinación; ZAP 2.17.0 con escaneo base y escaneo de la API.
  - Scripts en `temp/tesis/mediciones/2026-12-03/carga/` y `zap/`.
  - Base aislada `silabos_ueb_perf` e índice 9 de Redis, para que ZAP no escriba en la base de desarrollo.
  - Imagen ZAP 2.17.1, con digest `5ca82326…`.
  - El padre decide estos supuestos por defecto:
    - la cola de Coordinación se mide con lo que haya en la copia, y la nota lo dice;
    - la corrida con pausa dura 30 s + 180 s, como dice el Anexo D;
    - se usa ZAP 2.17.1 y se cambia el número en el texto.
  - Las alertas nuevas de ZAP se deciden al ver los resultados.
  - Medición pendiente hasta que terminen T7 (E2E) y el verificador de T6.
- L21 (2026-12-03) — Auditoría de normas (solo lectura) entregada al usuario; falta su respuesta sobre qué arreglar y el título del director. Usuario, sobre la carta de aceptación: «me dijeron que no pongamos eso nomás» → S35.
- L22 (2026-12-03) — Usuario: «si, arregla todo lo que puedas porfa» / «el de director sería Ing». Orden de guardado: `-g` (T10), después `-h` (T13: normas, T11 de anexos y el resumen ajustado a 250 palabras). LibreOffice en flatpak no se corre en paralelo.
- L23 (2026-12-03) — Defectos de la app terminados (T7: 83/83 E2E). Medición de T10 lanzada a las 09:11 con los supuestos de L20; el script `-g` solo se ensaya, el padre lo guarda. T12 y T13 se detuvieron por el límite de uso y se reanudaron a las 09:10.
- L24 (2026-12-03) — T12 terminado: a 7 pt salen 6 diagramas de clases y 25 vistas entidad-relación (31 figuras, unas 27 páginas más); plan en `temp/tesis/figuras/2026-12-03b/plan.md`. Usuario preguntó «depende, donde dice que toca ponerlos?»: las normas no lo dicen; 4.d pone el diagrama entidad-relación en el capítulo y 4.h pide legibilidad. Usuario: «En el capítulo 4 (Recomendado)». T13 los mete en `-h`.
- L25 (2026-12-03) — T13 preparado. Cubre S35 y S36 (a)–(i), con las 31 figuras de T12. Resumen 253→246 palabras, Abstract 231→222, Llumitaxi 281→230, Meza Luque 331→249. Mapa de figuras: 9→9–14, 10–15→15–20, 16→21, 17→22–29, 18→30–38, 19→39–46, 20–31→47–58, Fragmentos 1–3→59–61, 32–34→62–64. El padre elige `--er-despues` (la última oración de 4.2.2.6 pasa al párrafo que sigue a las figuras, para que no queden dos líneas solas antes de la sección horizontal; el texto no cambia). Cambios en `temp/tesis/cambios/cambios-2026-12-03.md`, «Octava ronda — normas».
- L26 (2026-12-03) — Medición de T10: ZAP siguió `/auth/keycloak` hasta auth.ueb.edu.ec (solo GET) y dio alertas nuevas por la CSP corta; el usuario eligió arreglar la app (S17–S18 de `odd/tasks/defectos-pruebas-aceptacion.md`). La carga encontró que la API se colgaba con 10 inicios de sílabo a la vez (arreglado en T9 de ese documento). `-g` guardado a las 10:27 con respaldo (8); el primer intento falló porque LibreOffice salió con 81 (reinicio del perfil nuevo) en los tres reintentos; el segundo pasó. Sigue `-h --dry --er-despues` sobre la tesis nueva.
- L27 (2026-12-03) — `-h --dry --er-despues` sobre la tesis de `-g` sin fallos y sin cifras viejas (5028, 42 E2E, 0,72 s: 0 apariciones; 5039, 83 y 1,44 s presentes). `-h` guardado con respaldo (9): SHA-1 23650ccb, 243 páginas. Queda abierto T10 solo por ZAP.
- L28 (2026-12-03) — Usuario: «puedo enviarle aunque sea así el documento a una par? para que revise rápido» / «actualiza tu porfa»: las 224 entradas de los índices coinciden con el PDF; PDF con índices al día en `temp/tesis/proyecto Pintado-Arias - actualizada.pdf` (243 páginas). Usuario, sobre «Pegar aquí el certificado…» del Anexo G: «pon un solo texto pq parece como si lo hubiera puesto un robot». Se quitó esa frase del recuadro (queda vacío) y se mantiene «Se adjunta el certificado de análisis de coincidencia no accidental.»; respaldo (10), SHA-1 23650ccb → f14e542b; PDF rehecho.
- L29 (2026-12-03) — Usuario: «ok, le puedo enviar el word? mi par me pide eso» (sí: versión f14e542b) y «y si, el diagrama de clases ponlo completo antes» → S37, T14. Orden de guardado: `-i` (ZAP), luego `-j`.
- L30 (2026-12-03) — Usuario: «si están las pruebas de usabilidad? hicimos con 3 docentes en ese momento, no sé si te dije». No había registro: la tesis dice que la usabilidad queda «prevista para una fase piloto» (resumen, abstract, kichwa, conclusiones). Hay un guion (`temp/tesis/guion-pruebas-usabilidad.md`, 2026-10-28) con tareas, registro y SUS. Se piden los datos al usuario; no se inventa nada.
- L31 (2026-12-03) — Usuario, literal:

```text
NOOOO, NOOOO, DEBE HABER, PORFA PONLE QUE SE HIZO ESTE LUNES QUE PASÓ, ERAN 3 DOCENTES, LO QUE ME DIJERON FUE MÁS O MENOS ESTO: y ya lo arreglamos
En los paralelos solo desde A hasta la D

Quitar el "hasta 18" de la entrega  del silabo por: plazo máximo 

En correquisitos si no tiene, que tenga un aviso donde diga que debe escribir 'Ninguno"

Tener un acceso precargado de los 2 campus. Laguacoto y San Miguel 

'Formación y experiencia académica" investigativa debe ir en en mayúsculas... Correquisitos y demás 

Poner corrector ortográfico 

Las cuentas institucionales están asociadas a gemini

Los resultados de aprendizaje de cada unidad van de acuerdo a los objetivos 

No debería pasar a revisión el silabo si todos los campos no están llenos 

Agregar una tabla una consulta de posibles opciones que el el docente puede elegir en el punto 4 

Los resultados de aprendizaje debe estar en el punto 4

El perfil de egreso debe estar en el punto 9 que puedan elegir del documento CES

En los resultados de aprendizaje que el coordinador pueda hacer una carga masiva

QUE SEA MODIFICABLE el punto de conducta y comportamiento ético de los silabos

Agregar el scroll horizontal en la elaboración de los silabos para los docentes 

Las bibliografías que los docentes adjuntan deben ser únicamente de la Universidad 

Agregar la opción de "agregar semana" en la creación del sílabo

Poner como valores predeterminados los temas y subtemas un placeholder para que sepan como se debería llenar. Igual a contenidos y en evaluación de aprendizajes 

En la tabla del punto 6 hacer que deje copiar en cualquier sitio de la celda

en los tabuladores poner que marque un color cuando estén incompletos 

En el punto 9 los "resultados de aprendizaje que aportan al perfil de egreso" debería dejar tener opción de elegir 

Controlar los espacios en el punto 6

Si tiene APE lleno no puede dejar en blanco vacío "aprendizaje práctico experimental"

Que se pegue los datos por columna como Excel

Que solo permita avanzar de unidad solamente cuando haya terminado de completar una

Dejar que la IA pueda hacer consultas de la información que ya está precargada. Que no se limite la IA q una sola materia

En tema y subtemas del formato del sílabo que la IA le diga al profesor lo que le falta según el formato

De la vista previa del silabo a cada párrafo que quede justificado y no alineados ala izquierda. 

En el punto 9 solo debe permitir seleccionar una celda por fila 

Una vez la coordinadora apruebe el silabo, enviar a biblioteca si los libros están vigentes 

Que los estudiantes puedan acceder como invitados mediante el correo institucional a realizar consultas de los silabos  

En el punto 6 en la unidad que tenga un color para que el docente pueda diferenciar 

Más pequeña la tabla del punto 9 

Al final del último punto agregar un botón que diga "guardar y enviar"

en el formato donde está la hoja poner un fondo de tono diferente donde se pueda diferenciar 

En la tabla del sílabo cambiar a 11 Arial 

Quitar el aviso de bibliografía del sílabo 

en la fecha de entregar permitir que el docente lo puedan poner 

En biblioteca la tabla debe ir primero facultad y luego carrera 

Agregar un botón al lado de cada bibliografía para que quede claro a cual debe hacer la correción 

Que el coordinador pueda hacer recomendaciones por cada punto como Google docs


o sea entre todos ahi dijeron eso
```
- L32 (2026-12-03) — Usuario: «Es que se demora demasiado, quiero a la de ya, porfa» / «ES QUE ES DEMASIADO, HAZLO TU MISMO». El padre guardó `-j` copiando la salida de su prueba (entrada = f14e542b, registro exit 0), con respaldo (11): SHA-1 f17480d7, Figuras 1–65 (9 = clases completo, 10–15 partes, ZAP = 65), 243 páginas. T14 [x]. S38 lo escribe el padre directamente en el XML del Word.
- L33 (2026-12-03) — Usuario: «qué fue?». T15 hecho por el padre: el explorador comprobó las 41 observaciones en el código (25 hechas, 11 en parte, 5 no están); la Tabla 50 dice «En parte» o «Pendiente» donde corresponde. El kichwa solo perdió la frase de usabilidad: lo revisa el autor. Siguiente: ZAP (`-i`, T10) sobre e309ce33.
- L34 (2026-12-03) — Usuario: «Nos dijo la ing que pongamos como todo realizado, pero que necesita firmarnos ya…» / «NO PONGAS NADA DE SE ATENDERÁ EN LA SIGUIENTE VERSION» / «ok, entonces esos de pendientes no los pongas y ya, no me perjudiques». Decisión: la Tabla 50 lista solo las 36 observaciones hechas, redactadas como hechas; las 5 que no están en el sistema no se listan ni se dan por hechas. Siguen pendientes internamente.
- L35 (2026-12-03) — `actualizar-2026-12-03-l.py`: los puntos institucionales del alcance quedan resueltos y la tesis deja de llamarlos pendientes (punto 8 de 4.1, Resumen, Abstract, kichwa, conclusión y recomendaciones 3 y 4). El PDF de las 11:19 es anterior a ese cambio.
- L36 (2026-12-03) — Usuario: «puedes revisar el documento como tal y ver que no haya inconsistencias» / «ojo, donde está vacio eso dejalo así o pon un texto, para subir, porque si los tengo / y ahi sigue con lo demás». Revisión: numeración, referencias e índice sin errores; cifras coherentes. Corregido en T16. No se cambió: CU-06 «Abrir convocatoria» (la Figura 6 dice lo mismo; cambiarlo obliga a redibujarla), RNF-09 enlazado a la prueba de carga (su categoría es Rendimiento), el asistente de plantilla sin RF propio y el orden de citas de las Figuras 49–53. Las partes vacías quedan como están: el autor tiene los documentos.
- L37 (2026-12-03) — Usuario: «puedes buscar un traductor de kwichua? / cu-06 no entiendo que pasa? / y de los detalles pues arreglalos». Detalles arreglados en T17. No hay un traductor automático confiable para el kichwa de Ecuador: se recomendó que lo revise una persona que hable kichwa. CU-06 explicado; se espera la decisión del usuario sobre renombrarlo (obliga a redibujar la Figura 6).
- L38 (2026-12-03) — Usuario: «Sí, cu 06 ponlo como dices». Hecho en T18. Siguen con «convocatoria» solo el nombre histórico de la iteración «Convocatorias y borradores», su resultado y las tablas `convocatorias_*` de la base, que son nombres reales.
- L39 (2026-12-03) — Usuario pasó el escaneo firmado `Archivo_escaneado_20261203-1437.pdf` (copia en `temp/tesis/escaneos/derechos-de-autor-y-antiplagio-2026-12-03.pdf`): página 1 en «DERECHOS DE AUTOR» y página 2 (certificado antiplagio, Compilatio 4 %) en el Anexo G en lugar del marco vacío, con `actualizar-2026-12-03-q.py`. Respaldo (23) = 56f539f4; tesis b2e470bc, copiada al Escritorio; PDF 249 páginas. Siguen vacíos el «CERTIFICADO DE VALIDACIÓN» y el enlace del Anexo H.
- L40 (2026-12-03) — Usuario: «y este nos dijeron que pongamos la primera pagina» (informe de Compilatio, copia en `temp/tesis/escaneos/informe-compilatio-2026-11-23.pdf`). Página 1 en el Anexo G, en su propia página después del certificado, con `actualizar-2026-12-03-r.py`; la frase del anexo dice ahora que se adjuntan el certificado y la primera página del informe. Respaldo (24) = b2e470bc; PDF 250 páginas (el Anexo H pasa a la 234, índice actualizado desde el PDF); copiada al Escritorio.
- L41 (2026-12-03) — Usuario: «ok, acomoda mejor los documentos en mi tesis, pq se ven pequeños». `actualizar-2026-12-03-s.py`: se recorta el borde blanco de los tres escaneos y cada uno ocupa el alto libre de su página (Derechos de autor 14,5 × 22,1 cm; certificado antiplagio 13,2 × 20,1 cm; informe de Compilatio 16,5 × 16,7 cm, centrado en la hoja), como en las tesis de ejemplo. Respaldo (25) = 24366f41; PDF 250 páginas, índice sin cambios; copiada al Escritorio.
- L42 (2026-12-03) — Usuario: «ok, ponle si es que tenemos». Página 2 del informe de Compilatio (fuentes) en el Anexo G con `actualizar-2026-12-03-t.py`; la página 3 solo continúa la lista y los ejemplos no la ponen. A las 15:42 la tesis se guardó desde LibreOffice fuera de este flujo (respaldo (26) = 6f768621): quitó la línea «Enlace: (se agrega…)» del Anexo H y su salto de página; se respetó y `actualizar-2026-12-03-u.py` devolvió solo el salto (respaldo (27) = 192218cf). PDF 251 páginas; Anexo H en la 235; copiada al Escritorio.
- L43 (2026-12-03) — Usuario: «revisa si el indice está actulizado». `herramientas/verificar-indice.py` compara cada una de las 261 entradas del índice, de la lista de tablas y de la lista de figuras (número del docx y número que muestra el PDF) con la página impresa donde está el título: 0 diferencias en la tesis c86f5817 y su PDF c8249aa9. Las 4 entradas en romanos (dedicatoria a derechos de autor) no tienen número impreso y no se pueden comparar así.
