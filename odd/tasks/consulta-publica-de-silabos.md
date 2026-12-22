# Consulta pública de sílabos

Objetivo: que cualquiera, sin iniciar sesión, pueda ver y descargar los sílabos aprobados del período actual de cualquier carrera. Está pensado para los estudiantes. Rama: main. Pruebas: vitest (API y web).

## Specs

- S1 — Pedido del usuario (2026-12-21), textual: «Modo invitado. Cualquier usuario podrá ver los sílabos de cualquier carrera […] entonces no es necesario que hagan login no?».
- S2 — Sin cuenta ni «usuario invitado»: una sección pública de solo lectura. En la pantalla de ingreso, un enlace «Consultar sílabos».
- S3 — Pedido del usuario (2026-12-21), textual: «debe estar firmado, debe ser el documento final». Se entrega el mismo PDF firmado que ya se genera, sin crear otra versión.
- S4 — Pedido del usuario (2026-12-21): «solo el periodo actual». Solo sílabos en estado «Aprobado» de ese período; los demás no aparecen ni se pueden pedir por su dirección.
- S5 — La pantalla: elegir carrera, buscar por asignatura o código, ver asignatura, ciclo y paralelo, abrir el PDF en el visor de la app y descargarlo. Cambiado por S9.
- S6 — La parte pública no devuelve nada más que lo de S5: ni usuarios, ni correos, ni revisiones, ni comentarios, ni borradores.
- S7 — Límite de peticiones por dirección IP. Solo se sirven archivos ya generados: una visita nunca arma un PDF.
- S8 — Pedido del usuario (2026-12-21), textual: «Periodo actual sería hasta que acabe el periodo académico como tal». Se muestra el período con sílabos aprobados que aún no termina (el que empezó antes, si hay dos); puede ser uno que todavía no empieza.
- S9 — Pedido del usuario (2026-12-21), textual: «La página está bien aburrida la página, además debería ordenarse por facultades, debería salir todas las facultades y carreras, materias y paralelos, sino hay en una entonces pongamos algo como que no hay o algo y ya».

## Decidido

- Los datos de discapacidad se publican tal como están en el documento: no llevan nombres (usuario, 2026-12-21). Se avisó que en un paralelo pequeño pueden señalar a alguien.
- El PDF firmado lleva en su certificado la cédula de quien firma. No es problema: esos documentos ya se suben al EVEA (usuario, 2026-12-21).

## Tasks

- [x] T1 (S3, S4, S8) — comprobar qué archivo es el PDF firmado final y cómo se determina el período actual.
- [x] T2 (S4, S6, S7) — rutas públicas de la API: carreras, sílabos aprobados de una carrera y su PDF, con límite de peticiones y pruebas de lo que no debe salir.
- [x] T3 (S2, S5) — pantalla pública y enlace en el ingreso, también en celular.
- [x] T4 — `temp/sistema.md`, revisión independiente (es un acceso sin sesión) y producción.

## Log

- L1 (2026-12-21) — «ok, ahora me pdieron algo medio complicado: Modo invitado / Cualquier usuario podrá ver los sílabos de cualquier carrera».
- L2 (2026-12-21) — respuestas del usuario: documento final firmado, solo el período actual, para estudiantes. Sobre los avisos: «No, dejalo así, no pasa nada» y «NO pasa nada, porque de hecho como funciona es que suben en el un evea eso».
- L3 (2026-12-21) — hecho: el PDF final es el de la exportación completada de la última revisión. No lleva la firma digital dentro del archivo (las firmas se guardan aparte y el PDF muestra el sello con QR), así que tampoco lleva la cédula: corrige lo avisado antes. Límites por dirección IP: 600 listas y 120 archivos por minuto. API en `server/syllabus/publicSyllabi.ts`, pantalla en `app/(auth)/consultar`.
- L4 (2026-12-21) — revisión independiente (`/code-review medium`), cinco observaciones, corregidas: tabla con orden, paginación, fila pulsable y búsqueda en la dirección; rutas en `apiRoutes.json`; «Descargar» solo con el PDF cargado; aviso del límite en español; S8 con la regla confirmada. Pruebas: web 1.874, API (rutas y consulta pública) 751.
- L5 (2026-12-21) — S9 hecho: portada con foto, facultades con logo, carreras en tarjetas y materias por ciclo con sus paralelos.
- L6 (2026-12-21) — corrección del usuario, textual: «No, mejor hagamos que sea primero por facultad nomás que salga, cuando entre a una ahí me saldrá las carreras dentro». Reemplaza esa parte de S9: facultades → carreras → materias.
- L7 (2026-12-21) — ajustes del usuario: sin buscadores de facultad y carrera, sin códigos, paralelos en círculos, malla en desplegable y, textual, «el botón abre el blob nomás, no otra página»: el paralelo abre el PDF en otra pestaña y se quitó la pantalla del documento (cambia S5).
- L8 (2026-12-21) — «Dije blob, me abrio otra pestaña» y «recuerda que era como una ventana flotante»: el paralelo abre la ventana flotante de `/visor-pdf` con el blob del PDF. `/visor-pdf` deja de pedir sesión (solo lee `blob:` del propio sitio).
