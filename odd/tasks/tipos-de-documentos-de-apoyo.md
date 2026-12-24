# Tipos de documentos de apoyo

Administración decide qué documentos se piden. Coordinación ve un formulario con una entrada por cada uno y sube un solo archivo en cada entrada. Rama: main. Pruebas: vitest (API, web y shared) y una copia de la base para la migración.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «ok, ahora quisiera como poder definir que tipos de documentos puede subir coordinación, por ejemplo que salga como un formulario, y ahi verán entradas para subir cada archivo, lo que toca hacer es que admin decida que tipos de documentos se admiten, cómo lo ves? Por ejemplo admin configura: - Proyecto de carrera - TIC TACS - HABILIDADES BLANDAS - etc, no sé qué más se necesite, malla tal vez, pero así mejor, para que no suban cualquier cosa creo».
- S2 — Respuestas del usuario (2026-12-24), textuales, a la propuesta: «1. ok / 2. No, solo pedimos PDFs / 3. Demos la posibilidad para que sea un documento de tipo institucional, coordinación lo veo pero no editar». La 1 aprueba la tabla nueva; la 2 descarta Excel y deja solo PDF, también sin Word; la 3 agrega los tipos institucionales.
- S3 — Administración, en «Documentos de apoyo» de su menú (`/admin/documentos-apoyo`; ver L7): agrega, edita y elimina tipos. Cada uno tiene nombre, una indicación corta (opcional), si es obligatorio y quién lo sube: cada carrera o Administración.
- S4 — Un tipo institucional tiene un solo archivo para toda la universidad. Lo sube Administración en esa misma pantalla. Coordinación lo ve y lo descarga, los docentes de todas las carreras lo ven en el visor, como los demás, y el asistente lo lee; nadie más lo cambia.
- S5 — Coordinación (y Administración dentro de una carrera) ve una entrada por tipo, con un solo archivo: subir, ver, descargar, actualizar y eliminar, con el estado de la lectura de la IA. Ya no escribe nombres: el documento se llama como su tipo.
- S6 — Solo PDF, de hasta 5 MB (ver L11). Se quita lo que solo servía para Word: la conversión, su trabajo en la cola, sus estados y sus columnas.
- S7 — Un obligatorio que falta sale en los pendientes de quien lo sube, sin bloquear el proceso.
- S8 — Base de datos: tabla `tipos_documento_apoyo` y, en `documentos_apoyo`, su tipo; `carrera_id` vacía si es institucional. La base impide dos archivos del mismo tipo en una carrera. Se quitan `titulo_documento`, `estado_vista` y `archivo_vista_id`.
- S9 (supuesto) — Vienen creados los tipos propuestos: «Proyecto de carrera», «Habilidades blandas», «TIC, TAC, IA y bibliografía» y «Reglamento de evaluación» (institucional). Administración los puede cambiar.
- S10 (supuesto) — Un documento que ya exista no se pierde: queda en un tipo con su mismo nombre, y un Word que ya tenía su PDF se queda con el PDF.
- S11 (supuesto) — Eliminar un tipo elimina sus archivos, con confirmación que dice de cuántas carreras son. Un tipo con archivos no cambia de quién lo sube.

## Tasks

- [x] T1 (S8–S10) — migración y esquema, probada en una copia con documentos antiguos.
- [x] T2 (S3, S4, S11) — API de los tipos.
- [x] T3 (S4–S6) — API de los archivos por tipo, lectura de la IA, asistente, gasto y guiones.
- [x] T4 (S5) — pantalla de Coordinación y ventana del docente.
- [x] T5 (S3, S4) — pantalla de Administración.
- [x] T6 (S7) — pendientes.
- [x] T7 — ayudas, guías, prueba de punta a punta, `temp/sistema.md`, revisión independiente y prueba real en local.
- [x] T8 (S3, S5; ver L10) — filas más livianas en Administración y en Coordinación.

## Log

- L1 (2026-12-24) — Pedido original y respuestas: ver S1 y S2.
- L2 (2026-12-24) — Los documentos reales de Software (`temp/referencias/documentos-carrera`) coinciden con la lista del usuario. La malla no va: ya está en el sistema y el asistente la consulta con `leer_malla`. El de TIC y TAC es un Excel; el usuario decidió pedirlo en PDF.
- L3 (2026-12-24) — Migración ensayada en una copia con documentos antiguos: dos con el mismo nombre en una carrera (el segundo queda como «… (2)»), el mismo nombre en dos carreras (comparten tipo), un Word con su PDF (se queda con el PDF y su ficha) y uno llamado como el tipo institucional (queda «… de la carrera»). Con un Word sin PDF se detiene y no cambia nada. Aplicada en local, donde no había documentos.
- L4 (2026-12-24) — SQL nuevo probado contra esa copia: 19 comprobaciones (unicidad por tipo y carrera, institucional visible en dos carreras, pendientes, gasto, asistente y borrado de un tipo), más `fusionar-carreras.sql` y la consulta de `reorganizar-bucket.ts`.
- L5 (2026-12-24) — Prueba real en local con almacenamiento, cola e IA: Administración sube el institucional, Coordinación no lo puede cambiar, sube y reemplaza el suyo, el docente ve los dos y el asistente los recibe con su resumen; al quitar los tipos de prueba se borran sus archivos. Costó 0,12 centavos. El usuario subió su guía real de 26 páginas desde la pantalla nueva: ficha de 27 datos en 76 s y 2 centavos.
- L6 (2026-12-24) — Suites completas: API 3.364, web 1.996, shared 488. Con tres procesos pesados a la vez la web dio tiempos agotados en el constructor de la plantilla; sola pasa.
- L7 (2026-12-24) — Corrección del usuario, textual: «ponlo en el sidebar mejor, no en configuracion». La sección de Configuración pasa a una pantalla propia en el menú de Administración, después de «Plantilla de sílabo», con «Agregar documento» en la cabecera.
- L8 (2026-12-24) — Prueba de punta a punta en una copia aislada (otra base, otro Redis, otros puertos y carpeta de archivos propia): Coordinación sube, reemplaza, abre y elimina su documento, y no puede cambiar el institucional. Las capturas mostraron «Falta» en Administración para los que sube cada carrera; corregido: solo lo ve quien lo sube.
- L9 (2026-12-24) — Revisión independiente: ocho avisos, todos atendidos. (1) Dos subidas a la vez del mismo documento podían borrar el archivo ya guardado: cada subida tiene su propio nombre y solo se borra ese archivo. (2) Con dos carreras y dos pestañas, la pantalla vieja cambiaba el documento de la otra carrera: ahora dice qué carrera muestra y el servidor responde 409. (3) Al quitar un tipo se cuentan también los archivos de carreras inactivas, y se vuelven a contar al abrir la confirmación. (4) La especificación decía que el docente descarga; solo lo ve, como antes. (5) Una consulta en curso ya no borra de la pantalla lo recién subido. (6) La migración aguanta «Guía», «Guía» y «Guía (2)» en una carrera. (7) El botón de subir dice de qué documento es, el error se anuncia y el foco no se pierde. (8) Textos que pedían usar un botón que Coordinación no tiene en los institucionales.
- L10 (2026-12-24) — Corrección del usuario, textual, con capturas de las dos pantallas: «No me gusta el diseñi de este, siento que se ve muy cargado […] igual en los que están subidos […] en la vista de coordinador». Había hasta seis botones y dos chips por documento. Ahora el archivo va en un renglón que se abre al pulsarlo, con su estado y un menú de tres puntos (Ver, Descargar, Actualizar, Eliminar); Administración lleva un solo lápiz por documento y «Quitar de la lista» pasó a esa ventana; el conteo dice «Subido en 3 de 12 carreras». Al mirarlo a 800 px se vio que las cajas se salían de la tarjeta, desde antes: las columnas siguen ahora el ancho de la tarjeta. Probado en una copia aislada, de 320 a 1920 px, en claro y oscuro: subir, reemplazar, abrir, eliminar, y a dónde va el foco al cancelar.
- L11 (2026-12-24) — Pedido del usuario, textual: «los pdfs de documentos solo hasta 5MB nomás». El límite baja de 20 a 5 MB en la pantalla y en la API. El documento más grande de Software pesa 1,5 MB. Lo ya subido no cambia.
- L12 (2026-12-24) — Correcciones del usuario, textuales: «Mejor donde está el botón de 3 puntos ahi pon dentro editar» y «el botón debía estar fuera de esa card, como el lapiz». En Administración cada fila lleva un solo botón de tres puntos, en el sitio del lápiz y fuera del recuadro del archivo, con «Editar» dentro. Revisado en capturas de computadora y celular: los cuatro botones en la misma columna, y el foco vuelve a ellos al cerrar las ventanas.
- L13 (2026-12-24) — Correcciones del usuario, textuales, con captura de Coordinación: «los chip mejor ponlos acá como el resto» (flecha de «Listo» hacia el nombre del documento) y «el cambio del bitón debía verse igual así en coordinacion». El estado va junto al nombre y los tres puntos quedan fuera del recuadro en las dos pantallas. Capturas de computadora y celular, y la prueba de Coordinación en el navegador, bien.
- L14 (2026-12-24) — Corrección del usuario, textual, con captura de «Agregar documento»: «borra lo que encierro y pon un tab mejor en 1 y pon Coordinación en vez de carrera». Se quitan las tres explicaciones de la ventana, y «¿Quién lo sube?» se elige con pestañas: «Coordinación» o «Administración». La guía y la ayuda lo dicen igual.
- L15 (2026-12-24) — Pedido del usuario, textual: «LA indicación ponle oblugatorio y pon placeholder para ejemplo». La indicación es obligatoria en la ventana y en la API; la columna no cambia y los cuatro tipos creados ya la tienen. Nombre e indicación llevan un ejemplo dentro del campo.
