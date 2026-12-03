# Manuales al día

Poner el manual de usuario y el manual técnico (docx del 22-nov-2026) al día con el sistema actual (313 commits después). Rama: main (los manuales viven fuera del código, en `temp/tesis/manuales/`; se publican en el repositorio `proyecto-grado-silabos-backend`, carpeta `manuales/`). Pruebas: lectura estructural del docx y, en el manual de usuario, capturas de la app local.

## Specs

- S1 — «puedes actualizar los manuales hasta mientras?» (2026-12-03). Los dos manuales: `temp/tesis/manuales/Manual de usuario - Sistema de Gestión de Sílabos UEB.docx` y `temp/tesis/manuales/Manual técnico - Sistema de Gestión de Sílabos UEB.docx` (SHA-1 669fe3f5 y 36efc973, iguales a los de `proyecto-grado-silabos-backend/manuales/`).
- S2 — El manual de usuario describe las pantallas, botones, textos y pasos del sistema actual para los cuatro roles (Administrador, Coordinador, Docente, Bibliotecario). Se quita lo que ya no existe (por ejemplo, el perfil docente y «Convocatorias») y se agrega lo nuevo. Fuente de verdad: el código y `docs/sistema.md`; los cambios desde el 22-nov se ven con `git log --since=2026-11-22`.
- S3 — Las capturas del manual de usuario que ya no coinciden con la pantalla se rehacen con la app local (http://localhost:3000) y los navegadores por rol, con datos de prueba. Mismo tamaño y estilo que las demás.
- S4 — El manual técnico describe la arquitectura, instalación, variables de entorno, despliegue (Docker/Dokploy), base de datos y migraciones (43), colas, seguridad (cabeceras CSP/COOP/COEP/CORP), pruebas y versiones actuales, sin datos secretos (sin claves, contraseñas, IP ni usuarios reales de producción).
- S5 — Se editan con Python sobre el XML del docx (lxml), con respaldo antes; LibreOffice solo al final para revisar el PDF, la tabla de contenido y la numeración de figuras. Se conserva el formato de la plantilla actual del manual (estilos, portada, encabezados).
- S6 — Los manuales se publican en el repositorio actual (`Giossue/proyecto-grado-silabos`, público), carpeta `docs/manuales/`, no en `proyecto-grado-silabos-backend` (L3). Los enlaces de los Anexos D y F de la tesis pasan a esa carpeta. Supuesto: el commit y el push los decide el usuario; aquí se dejan los archivos y la tesis listos.

## Tasks

- [ ] T1 (S1–S3, S5; ruta: escritor delegado, motivo: unidades en paralelo con T2) — manual de usuario reescrito: 59 páginas, 27 figuras (22 capturas nuevas en `capturas/manual-usuario-2026-12-03/`), sin «convocatoria» ni funciones retiradas; SHA-1 669fe3f5 → 449421ce, respaldo en `manuales/respaldos/`; script `herramientas/manual-usuario-2026-12-03.py` (`build` y `toc`). Segunda pasada (L5): Figuras 9, 10 y 26 rehechas con las sesiones de Admin y Bibliotecario. Faltan las Figuras 12 (Nueva tabla repetible) y 13 (Sílabos afectados): el editor de la plantilla está bloqueado mientras el proceso de sílabos local está abierto.
- [x] T2 (S1, S4, S5; ruta: escritor delegado, motivo: unidades en paralelo con T1) — manual técnico reescrito: describía el sistema anterior en Laravel/Vue; ahora Next.js 16, NestJS 12, Prisma 7, 43 migraciones, seguridad, despliegue y pruebas; 14 de 15 figuras nuevas; 81 páginas. SHA-1 36efc973 → 767d30e1, respaldo en `manuales/respaldos/`. Sin IP, usuarios ni claves de producción (comprobado por el padre). Script `herramientas/manual-tecnico-2026-12-03.py`. Aviso: `AGENTS.md` todavía describe tres opciones en «¿Quién lo llena?» (el código tiene dos).
- [ ] T3 (S1, S6; manuales copiados a `docs/manuales/` (449421ce y 767d30e1); tesis con los enlaces nuevos (`actualizar-2026-12-03-p.py`, respaldo (22) = 50c303f6, tesis 56f539f4); PDF 249 páginas (74399b35) y Escritorio hechos; publicación en el commit de este documento; ruta: padre en línea) — revisar los dos resultados (lectura y PDF), copiarlos a `docs/manuales/`, cambiar los enlaces de los Anexos D y F de la tesis (con respaldo y PDF) y preguntar por la publicación.

## Log

- L1 (2026-12-03) — Usuario: «puedes actualizar los manuales hasta mientras?»
- L2 (2026-12-03) — Los manuales se sacaron del anexo de la tesis (`herramientas/separar-manuales.py`) y se formatearon con `herramientas/manuales-formato.py`; hoy son documentos aparte. La tesis solo los enlaza (Anexos D y F), así que no cambia. App local: `silabos-dev`, `silabos-worker` y `silabos-gotenberg` corren como servicios de usuario.
- L3 (2026-12-03) — Usuario: «pero ya no debería estar ahí, porque ese es el de laravel». `proyecto-grado-silabos-backend` es el proyecto anterior en Laravel; el actual es `Giossue/proyecto-grado-silabos` (público). S6 y T3 reescritos.
- L4 (2026-12-03) — Usuario: «dejalos ahi, de hecho ese repo archivalo». `Giossue/proyecto-grado-silabos-backend` archivado en GitHub (sigue público y de solo lectura; estaba al día con el local, sin PR abiertos). Los manuales viejos quedan ahí.
- L5 (2026-12-03) — Usuario dio la contraseña de prueba (no se guarda en archivos) y pidió «Sube tu». Se suben solo `docs/manuales/` y este documento; los demás cambios del árbol son del usuario.
