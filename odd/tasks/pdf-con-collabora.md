# Collabora convierte el Word en PDF

Reemplazar Gotenberg por una Collabora recortada que solo convierte. Rama: main. Pruebas: vitest y el recorrido real de `temp/carga/recorrido.mjs`.

## Specs

- S1 — Usuario (2026-12-23): «me llama la atención collabora, pero me imagino que podemos moficcarlo o encontrar una imagen para enfocarlo solo en lo que necesitamos no?»; «ok, genial, dejemoslo ahí y ahora si cambiemos».
- S2 — Imagen propia en `infra/collabora` (669 MB, 211 MB de memoria), publicada por GitHub como las demás y sin dirección pública en Dokploy.
- S3 — La API le pide los PDF por `COLLABORA_URL`, con turnos (`COLLABORA_CONCURRENCY`, 2 por proceso) y el mismo título y autor de antes.
- S4 — Los PDF oficiales ya generados no se tocan.
- S5 — Gotenberg sale del proyecto. El del servidor lo apaga el usuario cuando vea que todo va bien.

## Tasks

- [x] T1 (S2) — en línea: `infra/collabora`, compose y publicación.
- [x] T2 (S3) — en línea: `pdfConverter.ts`.
- [x] T3 (S1, S4) — recorrido real y carga (L2).
- [ ] T4 (S5) — después del despliegue: comprobar la vista previa en producción y apagar Gotenberg (usuario).

## Log

- L1 (2026-12-23) — Comparación de seis motores con tres sílabos reales: `temp/carga/motor-pdf/LEEME.md`.
- L2 (2026-12-23) — En una copia: formato de la plantilla, formato con ejemplo, vista previa, dos PDF finales con firmas y QR (mismas páginas, imágenes y palabras que los de Gotenberg) y documentos de apoyo en `.docx` y `.doc`. 80 vistas previas en 10 s: 0 fallos y 22 s la más lenta (con Gotenberg, 61 s). La imagen arranca con el perfil de seguridad de Docker.
- L3 (2026-12-23) — Un sílabo aprobado conserva su PDF: `persistObject` devuelve el que ya existe.
- L4 (2026-12-23) — Mejora que quedó fuera: armar el Word cuesta cerca de medio segundo de CPU por vista previa (70 % en `@xmldom/xmldom`), incluso si el PDF ya estaba guardado.
- L5 (2026-12-23) — Arreglado lo de L4, pensando en el docente que edita (cada cambio exige un Word nuevo). Recorrido propio del XML, copia propia de nodos y la plantilla alineada en memoria: de unos 375 a 160 ms de CPU por Word, con la misma huella del documento en tres sílabos reales. El Word se arma de uno en uno por proceso (antes todos avanzaban a la par y ninguno salía hasta el final): 80 vistas previas en 10 s, 2 procesos, medidas seguidas en el mismo equipo, bajan de 9,3 a 5,2 s la más lenta y de 7,8 a 4,1 s la mitad, sin fallos.
