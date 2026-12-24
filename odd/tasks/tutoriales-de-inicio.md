# Inicio: bienvenida y tutoriales animados

Objetivo: que «Inicio» dé la bienvenida y enseñe el sistema con una serie de animaciones que se ven como la propia interfaz. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «Ahora en todos agrega una pantalla de Inicio y ese irá primero, añadelo en todos los roles».
- S2 — Pedido del usuario (2026-12-24), textual: «quiero poner como primero tutoriales, pero seria animaciones tipo motion graphics […] pero claro, similara la interfaz del sistema, hay manera? y antes una bienvenida con el nombre / La fecha / y como algo para dar la bienvenida al nuevo sistema de sílabos».
- S3 — Es una serie, textual: «ten en mente que serán una serie de tutoriales». Las piezas (ventana, botón, cursor, firma, recorrido) son comunes, y cada tutorial es un guion que las combina.
- S4 — Herramienta, textual: «Entonces solo GSAP». No se agrega otra librería de animación.
- S5 — Muestra: «Recorrido del sílabo», igual para los cuatro roles: elaboración, revisión de Coordinación, bibliografía, firma del docente y aprobación.
- S6 (supuesto; L10) — Empieza al abrir su tarjeta, no al entrar a «Inicio». Se puede pausar, repetir e ir a cualquier etapa.
- S7 (supuesto) — Con «Reducir efectos» o con el ajuste del equipo, cada etapa se ve como una imagen fija y se cambia desde la lista.
- S8 (supuesto) — GSAP se descarga solo al abrir «Inicio».

## Tasks

- [x] T1 (S1) — pantalla vacía en los cuatro roles, commit `5d152472`.
- [x] T2 (S2) — bienvenida, commit `f7fb70c5`.
- [x] T3 (S3–S8) — piezas comunes, reproductor, «Recorrido del sílabo», y ayuda y guía de «Inicio».
- [x] T4 — visto bueno del usuario al estilo (L5).
- [x] T6 (L12) — la música se guarda en el almacenamiento y la entrega la API.
- [ ] T7 (L12) — subir `musica.mp3` al almacenamiento de producción, una sola vez.
- [x] T5 — un tutorial por rol, propuesto por el asistente y aceptado con «ok, sigue con el resto» (L6).

## Log

- L1 (2026-12-24) — El primer intento llenaba «Inicio» con accesos y pendientes. Corrección del usuario, textual: «No, solo dije que crearas, pero no dije que poner». El contenido de «Inicio» lo define el usuario.
- L2 (2026-12-24) — Comparación de herramientas: Motion conviene para animaciones sueltas; Remotion exige permiso escrito a una universidad para usarse gratis; Rive obliga a dibujar cada animación a mano. GSAP es gratuito también para uso comercial, pesa unos 28 KB comprimido y permite encadenar guiones, pausar e ir a una etapa.
- L3 (2026-12-24) — «Recorrido del sílabo» dura unos 43 segundos. Revisado cuadro por cuadro en pantalla ancha (claro y oscuro) y en celular, con saltos entre etapas, pausa, cambio de ancho a mitad de la reproducción y movimiento reducido. La revisión descubrió que con movimiento reducido la etapa de Biblioteca salía sin sus libros; corregido y con prueba.
- L4 (2026-12-24) — Para agregar un tutorial: crear su carpeta con la escena y el guion (`Tutorial` en `types.ts`), y sumarlo en `HomeTutorials.tsx`. Cada etapa devuelve `main` y, si pasa a otra, `exit`; la imagen fija es el final de `main`. En los guiones se usa `fromTo` y no `from`: con saltos, `from` puede dejar piezas ocultas.
- L5 (2026-12-24) — Visto bueno al estilo y dos cambios, textual: «me gusta como va, no se puede poner sonidos? y me gustaría que el texto descriptivo de cada etapa saliera acá arriba […] por lo tanto de acá se hará un poco más pequeño». El texto va dentro de la animación, entre el recorrido (más pequeño) y la ventana. Los sonidos se generan con Web Audio (`sound.ts`), sin archivos; suenan solo al reproducir, no al saltar de etapa, y «Silenciar» se recuerda en el navegador.
- L6 (2026-12-24) — Textual: «ok, sigue con el resto». Un tutorial por rol, de cuatro etapas: Docente «Elaboración de un sílabo», Coordinación «Solicitud de corrección», Biblioteca «Verificación de la bibliografía» y Administración «Apertura del proceso de sílabos». Cada rol ve en pestañas el recorrido general y el suyo (`tutorialsByRole.ts`; reemplaza a lo dicho en L4 sobre `HomeTutorials.tsx`). Los movimientos de una tarea por pasos están en `taskMotion.ts`. En «Recorrido del sílabo», «Enviar» pasó al final de la última sección, donde está de verdad.
- L7 (2026-12-24) — Textual: «si, que entre a inicio, pero antes, en las firmas haz que salga mejor los QR». Las firmas de los tutoriales salen con un QR de adorno (no se puede escanear), como la hoja «Firmas electrónicas» del documento real. «Inicio» es la pantalla de entrada de los cuatro roles (`areaHomes` en `routes.ts`); quien abre un enlace directo sin sesión sigue llegando a ese destino. Las pruebas de extremo a extremo se actualizaron, sin ejecutarlas.
- L8 (2026-12-24) — Textual: «Ocupemos más espacio y quitemos esto que dice inicio». «Inicio» usa el ancho de las pantallas de documento (`size="document"`) y su título queda solo para lectores de pantalla (`titleHidden` en `PageFrame`). La animación crece con el ancho, hasta donde cabe a lo alto con sus botones.
- L9 (2026-12-24) — Textual: «Y pon mejor Bienvenido, Todo el nombre». El saludo es «Bienvenido, » y el nombre completo.
- L10 (2026-12-24) — Textual: «No me gusta que se vea como un tab y que eso ocupe mucho espacio, porque en una derecha quería poner como una entrada para acciones rápidas o como un resumen de lo pendiente, dependiendo del rol». Los tutoriales pasan a tarjetas con miniatura y duración que se abren en una ventana; GSAP se descarga al acercarse a una tarjeta, ya no al abrir «Inicio». A la derecha va «Pendientes», distinto por rol, con enlace directo en cada fila. Sin cambios en la API ni en la base. Una prueba comprueba que la duración anunciada es la del guion.
- L11 (2026-12-24) — Textual: «usa esta música para los tutoriales, ahi acomodale bien el volumen». Es «Tutorial Music» de Moonlight Sounds, descargada por el usuario (el nombre de la carpeta es el de Envato Elements). Fragmento de 57 s de la versión «loop», en mp3 de 80 kbps (0,7 MB), a -16 LUFS. Suena a unos -31 LUFS, por debajo de los efectos, que subieron de 0,35 a 0,55; entra en 0,8 s, se repite, se detiene con «Pausar» y se apaga en los 2 s finales. El archivo está en `apps/web/public/audio/tutoriales.mp3`, ignorado por git: el repositorio es público y la licencia no permite redistribuirla como archivo fuente (resumen de la ayuda de Envato; no se pudo leer el texto completo). Sin el archivo, el tutorial funciona igual, sin música.
- Para volver a generarlo: `ffmpeg -i …_loop.wav -t 57.03 -af volume=-6dB -ar 44100 -c:a libmp3lame -b:a 80k -map_metadata -1 musica.mp3`.
- L12 (2026-12-24) — Dónde queda la música, textual: «en minio no?». Reemplaza la ubicación de L11: el archivo vive en `tutoriales/musica.mp3` del bucket privado y lo entrega `GET /api/v1/help/tutorial-music`, solo con sesión y rol activo; el navegador lo recuerda un día. Sin el archivo la API responde 204 y el tutorial suena solo con sus efectos. Ningún registro de la base lo nombra, por eso `reorganizar-bucket.ts` deja intacta la carpeta `tutoriales/`. Ya está en el almacenamiento local; la copia para producción quedó en `Descargas/tutoriales/musica.mp3`, y ahí se sube desde la consola de MinIO, porque su API S3 no está publicada.
- L13 (2026-12-24) — Portadas, textual: «En las portadas puedes poner mejor como una pregunta o algo así». Cada portada lleva la pregunta que responde el tutorial (`question` en `catalog.ts`) en lugar de la fila de íconos; el título y la descripción siguen debajo. En pantallas angostas, donde la portada es una miniatura, se ve solo el botón de reproducir.
- L14 (2026-12-24) — Textual: «el sonido del teclado suena bien feo, no parece teclado, y estos textos hagamoslos más grandes». El tecleo deja de ser sintético: usa cinco pulsaciones reales («Black Ink» de kbsim, licencia MIT) unidas en `apps/web/public/audio/teclado.wav`, con su licencia al lado. Nunca se repite la misma dos veces seguidas, varía un poco en tono y volumen, y va a unas nueve por segundo con pausas desiguales; antes eran unas 16, todas iguales. Medido en el navegador, el tecleo queda unos 5 dB por encima de la música. El texto de cada etapa pasa de 1,15 a 1,5 em (de una a dos líneas); en celular sigue en 1,4 em porque no cabe más. Se acortó el primer texto de «Verificación de la bibliografía» para que quepa en dos líneas.
