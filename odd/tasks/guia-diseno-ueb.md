# Guía de diseño de la UEB

Adoptar por partes la guía de diseño de la UEB (`@ueb-development/ui-core`) en los componentes propios del sistema.
Rama: main. Pruebas: vitest en `web`.

## Specs

- S1 — Colores: usar en `apps/web/src/app/globals.css` los valores de la guía 1.0.0 en claro y oscuro, con la línea roja bajo la barra superior. Sin instalar la librería privada (decisión del agente, para no exigir su token al desplegar).
- S2 — Se conservan los colores del documento del sílabo, las unidades de la malla y el alto contraste. El texto cumple contraste AA en ambos temas (supuesto).

- S3 — «ok, ahora haz lo demás»: letra de títulos Argentum Sans (OFL, en el repositorio), radios y sombras de la guía, tarjetas, nombre del sistema al centro de la barra superior y pie institucional en la barra lateral. El documento del sílabo y su editor no cambian de letra; OpenDyslexic sigue valiendo en los títulos.
- S4 — Fuera de este paso (decisión del agente, pendiente del usuario): letra manuscrita UEB Script (viene del paquete privado, sin licencia a la vista, y el repositorio es público), iconos Tabler en lugar de Lucide y barra de accesibilidad de la guía (se conserva la propia). Se mantienen las alturas de botones y campos.

- S5 — «Es que quiero que hagas todo, colores, componentes, hover, todo» (2026-11-29). Los componentes propios (`components/ui` y los compartidos) se ven como los de la guía en todos sus estados: reposo, cursor encima, pulsado, foco, seleccionado, inválido y deshabilitado, con sus tamaños, radios, sombras, transiciones y efectos. Los iconos pasan de Lucide a Tabler. Se conservan la API, el comportamiento, la accesibilidad y las pruebas de comportamiento. Los esqueletos de carga siguen iguales a las pantallas. No cambia el documento del sílabo. Reemplaza la parte de S3/S4 sobre alturas e iconos.

## Tasks

- [x] T1 (S1–S2) — en línea: colores. Aprobada por el usuario.
- [x] T2 (S3) — en línea: tipografía, formas y marco. Commit local, sin subir.
- [x] T3 (S5) — delegada (contexto de la sesión): estados y tamaños de los componentes.
- [x] T4 (S5) — delegada (mismo agente, después de T3): iconos Tabler.

## Log

- L1 (2026-11-29) — «Quisiera adoptar eso de la guia, como tenemos componentes reutilizables, así que será fácil, vamos en orden, primero los colores»
- L2 (2026-11-29) — Se partió de la 1.0.0, la más reciente. Cambios sobre la guía para que el texto se lea: `warning` usa su marrón en claro; en oscuro `destructive`, `success` y `warning` usan sus variantes de texto. El borde de los campos de la guía tiene menos contraste que el anterior (no llega a 3:1). RED: `globals.colors.test.ts` fallaba con los colores anteriores; después, `web` 1408 pruebas y `tsc` sin errores. Revisado en pantalla en claro y oscuro.
- L3 (2026-11-29) — «ok, ahora haz lo demás». T1 subida en `bdf3609`. T2: RED en `globals.guide.test.ts` e `InstitutionalFooter.test.tsx`; después `web` 1413 pruebas y `tsc` sin errores; revisado en pantalla.
- L4 (2026-11-29) — «Es que quiero que hagas todo, colores, componentes, hover, todo». T2 queda en un commit local.
- L5 (2026-11-29) — T3 y T4 hechas por un agente: `web` 1421 pruebas, `tsc` sin errores, `eslint` con 2 avisos de variables sin usar. Respecto de la guía: texto en 14 px y no 16 px (protege la hoja del sílabo y las tablas densas), tablas sin cebra ni líneas verticales como la guía, hover de botones con borde atenuado en claro, sin cabecera de cristal ni efectos decorativos. Revisión independiente aprobada con compilación de producción y `pnpm install --frozen-lockfile`; corregida la clase `size-4.5.5`. En pantalla: «Usuarios y roles» y su diálogo de creación. Pendiente: visto bueno del usuario; UEB Script y barra de accesibilidad de la guía sin adoptar.
- L6 (2026-11-29) — «El hover stage del sidebar como que no coincide, borra Copyright © 2026 / Dirección de TIC's | UEB y pon el logo que usa la guia de estilos». Se tomó como referencia la plantilla pública que el usuario estaba mirando (`PlantillaUEB`, `ui-core` 0.8.0): fondo plano al pasar el cursor, degradado en la opción activa, opciones de 32 px con letra de 16 px y 8 px de separación, y el escudo con «UEB / Universidad Estatal de Bolívar» (`public/logo-ueb-escudo.png`, del repositorio público). Reemplaza esos puntos de la 1.0.0. `web` 1422 pruebas y `tsc` sin errores; revisado en pantalla.
- L7 (2026-11-29) — «ok, entonces usemos ese»: se vuelve a Lucide, como la plantilla (reemplaza T4 y la parte de iconos de S5). Cada icono es el que había antes; `package.json` y `pnpm-lock.yaml` quedan idénticos a los previos a T3. Solo es nuevo `Minus` en la casilla parcial. `web` 1422 pruebas y `tsc` sin errores; en pantalla, 27 iconos Lucide y ninguno Tabler.
- L8 (2026-11-29) — «y en el sidebar tienen como una animacion y efecto, pq no copias eso mismo?» y «Borra las descripciones de cada pagina, por ejemplo: Cuentas de coordinación, docencia y biblioteca. Y asi mismo los iconos». La animación vive en `src/app/globals.css` de `PlantillaUEB`; se copió (opción y subopción activas) en lugar del efecto de la 1.0.0, cuya regla sobre el icono anulaba su transición. Se agregó la cuadrícula del pie (`public/sidebar-grid.svg`). `PageFrame` ya no dibuja icono ni descripciones fijas; se conserva la línea de datos de las pantallas de detalle (materia, periodo, carrera, docentes; decisión del agente). `web` 1426 pruebas y `tsc` sin errores.
- L9 (2026-11-29) — «pero... porfa, copialo, te lo estoy diciendo varias veces». Desde ahora la referencia de todo el diseño es `PlantillaUEB` en ejecución, no `ui-core` 1.0.0. Se compararon sus colores en claro y oscuro y las clases de sus componentes: se tomaron `primary`, `muted`, `warning`, `input` y en oscuro `destructive`, `success`, `warning` e `input`; letra de 16 px en los componentes (el documento del sílabo mantiene 11 pt), efecto de pulsado, alternador seleccionado en `muted`, títulos de 20 px y rótulo «Menú». Los textos de error, éxito y aviso usan las variantes de texto de la plantilla. `web` 1426 pruebas y `tsc` sin errores; en pantalla, botón principal igual (color, 32 px, 16 px, 6 px de radio).
