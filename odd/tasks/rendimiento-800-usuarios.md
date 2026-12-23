# Rendimiento con 800 usuarios a la vez

Que la API responda con fluidez con 800 usuarios simultáneos y que la vista previa en PDF no falle cuando varios la piden juntos. Medido con k6 en local; el detalle está en `temp/carga/INFORME-RENDIMIENTO.md`. Rama: main. Pruebas: vitest y k6 (`temp/carga/`).

## Specs

- S1 — Usuario (2026-12-22): «quisiera probar con unos 800 simultaneos si se puede»; «la idea es ahora leer documentacion, que ya hiciste y comenzar a modificar y luego probar».
- S2 — La API corre en varios procesos (`API_PROCESSES`, 2 en producción). Si uno se cae, se repone; si caen seguidos al arrancar, el contenedor termina con error; al apagar, terminan todos.
- S3 — La plantilla ya interpretada se guarda en memoria y se renueva sola en cuanto cambia su fila en la base, en todos los procesos y también dentro de una transacción. Lo guardado no se puede modificar.
- S4 — Las consultas a MinIO por los logos al abrir un sílabo se guardan 60 segundos.
- S5 — Cada proceso manda a Gotenberg de uno en uno (`GOTENBERG_CONCURRENCY`) y espera su turno dentro de la API, porque Gotenberg rechaza lo que espera más de 30 segundos. Si está ocupado (429 o 503), se reintenta dentro de los 90 segundos de siempre.
- S6 — Las respuestas de la API no cambian.
- S7 — Sin IA en las pruebas de carga (usuario, 2026-12-22).

## Tasks

- [x] T1 (S2) — en línea: `start.ts`, `supervisor.ts`, Dockerfile y compose. 7293e766.
- [x] T2 (S3, S6) — en línea: `templateStore.ts`, `teacherAnswersStore.ts`, `formTemplate.ts`. ba38c798.
- [x] T3 (S4) — en línea: `institutionalLogos.ts`. ac704a3a.
- [x] T4 (S5) — en línea: `gotenbergConverter.ts`. f1ab93f4.
- [x] T5 (S1, S6) — repetir k6 con 800 usuarios y los PDF, y comparar las respuestas de antes y después (L6).

## Log

- L1 (2026-12-22) — «quisiera usar locust o k6 para simular interaccion en mi sistema, quisiera probar con unos 800 simultaneos si se puede».
- L2 (2026-12-22) — «no usen la IA aún en esas pruebas».
- L3 (2026-12-22) — Medido: un solo proceso llena un núcleo; con 800 de golpe el p95 es 6,5 s y 7,0 s (dos corridas). Con 2 procesos, 242 ms; con 2 procesos y la plantilla en memoria, 58 ms; con 4, hasta 1600 usuarios sin fallos. Más conexiones a la base no ayudan.
- L4 (2026-12-22) — PDF: 40 pedidos en 10 s fallaron en un 90 % con un sílabo que tarda 7 s en convertirse. Ese tiempo es raro (depende de dónde caiga el corte de página); lo normal es 0,5 s. No se toca la plantilla.
- L5 (2026-12-22) — «Ok, pero ya hiciste pruebas, ya sabes donde falla, la idea es ahora […] comenzar a modificar y luego probar».
- L6 (2026-12-22) — Con el código nuevo y 2 procesos: 800 usuarios de golpe, p95 81 ms y 0 fallos (antes 6,5 a 7,0 s). 80 PDF en 10 s: 0 % de fallos (antes 68,8 %), con esperas de hasta 61 s. 190 de 190 respuestas iguales a la versión anterior. Un cambio de plantilla se vio al instante en los dos procesos. Al matar un proceso, 0 fallos en 30 peticiones y se repuso. API: 3244 pruebas; `tsc` sin errores.
- L7 (2026-12-22) — Pendiente: conocer los núcleos y la memoria del servidor antes de subir `API_PROCESSES`; medir allá después de desplegar. No se midieron la firma, el ingreso con Keycloak ni la IA. Mejoras que quedaron fuera: unificar las consultas de `syllabusPayload` y quitar la segunda lectura del usuario en cada petición.
