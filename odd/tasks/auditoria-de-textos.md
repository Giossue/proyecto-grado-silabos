# Auditoría de los textos del sistema

Objetivo: que toda la interfaz, los mensajes del servidor, los correos, las guías y las ayudas tengan un registro institucional.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «A veces escribes como niño de 5 años mira esto» (sobre «Asistente IA») y «puedes hacer una auditoría asi mismo en el resto del sistema porfa».
- S2 — Se corrigen las frases coloquiales, la mezcla de «tú» y «usted», los mensajes demasiado técnicos y las ayudas largas. El asistente del docente sigue hablando de tú en su chat, por decisión anterior del usuario.
- S3 — No cambia ninguna función, dato ni permiso.

## Tasks

- [x] T1 (S1) — extraer y leer los textos visibles (unos 3.800, sin contar las instrucciones de la IA ni la documentación de la API).
- [x] T2 (S2) — corregir pantallas, mensajes del servidor, avisos y correos.
- [x] T3 (S2) — reescribir las guías y las 33 ayudas de fuera de «Asistente IA».
- [x] T4 — pruebas, normas de interfaz y `temp/sistema.md`.

## Log

- L1 (2026-12-24) — Ejemplos: «Faltan 3 cosas por completar» es «Faltan 3 elementos por completar»; «Nadie edita, envía ni revisa hasta que lo reanude» es «Suspende la edición, el envío y la revisión hasta que lo reanude»; «Era hasta el…» es «Fecha límite: …»; «Leyendo con IA» es «Procesando con IA».
- L2 (2026-12-24) — El ingreso con cuenta institucional y varios mensajes del servidor («Elige la fecha…», «Inténtalo de nuevo») trataban de tú; ahora, de usted.
- L3 (2026-12-24) — Tres ayudas decían algo falso: nombraban «Relaciones» en la malla y «Devolver al docente» en Biblioteca, que no existen, y afirmaban que la malla se bloquea con el proceso abierto, cuando se bloquea en pausa.
- L4 (2026-12-24) — Las ayudas bajan a unos 400 caracteres, salvo la plantilla y el sílabo del docente, que explican qué datos lee la IA. La del sílabo agrega que Administración puede consultar las conversaciones.
- L5 (2026-12-24) — Se dejó igual «Llene «…» en cada…», porque un archivo de referencia del sistema anterior lo compara letra por letra.
