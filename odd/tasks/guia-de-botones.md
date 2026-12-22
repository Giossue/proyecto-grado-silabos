# Guía de botones

Normalizar los botones de la web en pocos tipos fijos y dejar la guía escrita. Primer paso de la normalización de estilos de los componentes. Rama: main. Pruebas: vitest.

## Specs

- S1 — «quiero que normalicemos los estilos de los componentes, empecemos con los botones, la idea es pensar en establecer una guia de estilos […] principal, Secundario, Outlines, Destructive, solo icon outlines […] ahi tienes que establecer sun fondos, sombras, colores, etc. Lo digo porque hay demasiada variedad en diferentes pantallas, modales, etc» (usuario, 2026-12-21).
- S2 — Aprobado («hazlo», 2026-12-21): principal (azul), secundario (gris suave, sin borde; reemplaza `subtle` y `secondary`), outline (fondo de tarjeta y borde), destructivo (rojo sólido solo al confirmar; outline con letra roja para abrir la confirmación), solo icono outline. Dos tamaños: normal y pequeño. `success` pasa a principal y `lg` se quita.
- S3 — Aprobado con S2: quedan fuera de la guía el ojo de los campos, la ✕ de las ventanas, los iconos de la barra superior, la barra del editor y los enlaces «Volver».

## Tasks

- [x] T1 (S2) — vista previa en `/test/botones` (en línea); se quitó al aplicar la guía.
- [x] T2 (S2–S3) — variantes en `components/ui/button.tsx` y sus pruebas.
- [x] T3 (S2–S3) — pantallas y ventanas que se salían de la guía.
- [x] T4 (S2) — sección «Botones» en `.claude/rules/interfaz.md`.

## Log

- L1 (2026-12-21) — pedido del usuario (S1).
- L2 (2026-12-21) — inventario: 340 botones; `outline` 95, `ghost` 104 (52 solo icono sin borde), `default` 62, `subtle` 10, `destructive` 15, `secondary` 2, `success` 1; 108 con clases propias encima. Siguiente paso: que el usuario revise la vista previa.
- L3 (2026-12-21) — el usuario: «hazlo». Aplicado: `subtle` y `secondary` quedan en `secondary`, se quitan `success` y `lg`, nueva `destructive-outline`, iconos de filas y tarjetas con borde, acciones de texto `ghost` pasan a secundario, y confirmar «Quitar tabla» y «Quitar opción» va en rojo. Pruebas de la web y `tsc` observados. Falta que el usuario lo mire.
- L4 (2026-12-21) — el usuario: «ok, quita las sombras para los botones nomás». Se quitan de todos los botones, salvo los flotantes (supuesto).
- L5 (2026-12-21) — el usuario, sobre «Filtros» y «Columnas» en gris: «toca ponerlos en un grupo, no me gusta como se ven». Quedan unidos y con borde.
- L6 (2026-12-21) — el usuario: «estás unificando botones, era separar». «Filtros» y «Columnas» quedan separados, con borde.
- L7 (2026-12-21) — el usuario: «debe salir el borde […] como los demás elementos», «cuando lo doy click». Los outline abiertos llevan el borde de foco de los campos.
- L8 (2026-12-22) — el usuario, sobre «Asistente IA» y «Vista previa» en gris: «Este tipo de botones ya no los quiero, debes deshacerte y poner los blanco de siempre». Reemplaza el secundario de S2: 30 botones y la paginación pasan a `outline` y la variante `secondary` se quita. «Asistente IA» queda blanco con su borde que gira (supuesto: ese efecto lo pidió aparte).
