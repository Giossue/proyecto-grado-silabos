# Guía de diseño de la UEB

Adoptar por partes la guía de diseño de la UEB (`@ueb-development/ui-core`) en los componentes propios del sistema.
Rama: main. Pruebas: vitest en `web`.

## Specs

- S1 — Colores: usar en `apps/web/src/app/globals.css` los valores de la guía 1.0.0 en claro y oscuro, con la línea roja bajo la barra superior. Sin instalar la librería privada (decisión del agente, para no exigir su token al desplegar).
- S2 — Se conservan los colores del documento del sílabo, las unidades de la malla y el alto contraste. El texto cumple contraste AA en ambos temas (supuesto).

## Tasks

- [x] T1 (S1–S2) — en línea: colores. Aprobada por el usuario.

## Log

- L1 (2026-11-29) — «Quisiera adoptar eso de la guia, como tenemos componentes reutilizables, así que será fácil, vamos en orden, primero los colores»
- L2 (2026-11-29) — Se partió de la 1.0.0, la más reciente. Cambios sobre la guía para que el texto se lea: `warning` usa su marrón en claro; en oscuro `destructive`, `success` y `warning` usan sus variantes de texto. El borde de los campos de la guía tiene menos contraste que el anterior (no llega a 3:1). RED: `globals.colors.test.ts` fallaba con los colores anteriores; después, `web` 1408 pruebas y `tsc` sin errores. Revisado en pantalla en claro y oscuro.
