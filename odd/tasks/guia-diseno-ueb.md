# Guía de diseño de la UEB

Adoptar por partes la guía de diseño de la UEB (`@ueb-development/ui-core`) en los componentes propios del sistema.
Rama: main. Pruebas: vitest en `web`.

## Specs

- S1 — Colores: usar en `apps/web/src/app/globals.css` los valores de la guía 1.0.0 en claro y oscuro, con la línea roja bajo la barra superior. Sin instalar la librería privada (decisión del agente, para no exigir su token al desplegar).
- S2 — Se conservan los colores del documento del sílabo, las unidades de la malla y el alto contraste. El texto cumple contraste AA en ambos temas (supuesto).

- S3 — «ok, ahora haz lo demás»: letra de títulos Argentum Sans (OFL, en el repositorio), radios y sombras de la guía, tarjetas, nombre del sistema al centro de la barra superior y pie institucional en la barra lateral. El documento del sílabo y su editor no cambian de letra; OpenDyslexic sigue valiendo en los títulos.
- S4 — Fuera de este paso (decisión del agente, pendiente del usuario): letra manuscrita UEB Script (viene del paquete privado, sin licencia a la vista, y el repositorio es público), iconos Tabler en lugar de Lucide y barra de accesibilidad de la guía (se conserva la propia). Se mantienen las alturas de botones y campos.

## Tasks

- [x] T1 (S1–S2) — en línea: colores. Aprobada por el usuario.
- [x] T2 (S3) — en línea: tipografía, formas y marco. Sin commit; falta el visto bueno del usuario.

## Log

- L1 (2026-11-29) — «Quisiera adoptar eso de la guia, como tenemos componentes reutilizables, así que será fácil, vamos en orden, primero los colores»
- L2 (2026-11-29) — Se partió de la 1.0.0, la más reciente. Cambios sobre la guía para que el texto se lea: `warning` usa su marrón en claro; en oscuro `destructive`, `success` y `warning` usan sus variantes de texto. El borde de los campos de la guía tiene menos contraste que el anterior (no llega a 3:1). RED: `globals.colors.test.ts` fallaba con los colores anteriores; después, `web` 1408 pruebas y `tsc` sin errores. Revisado en pantalla en claro y oscuro.
- L3 (2026-11-29) — «ok, ahora haz lo demás». T1 subida en `bdf3609`. T2: RED en `globals.guide.test.ts` e `InstitutionalFooter.test.tsx`; después `web` 1413 pruebas y `tsc` sin errores; revisado en pantalla.
