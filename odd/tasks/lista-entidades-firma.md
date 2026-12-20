# Aviso cuando la lista de entidades certificadoras queda desactualizada

Objetivo: que Administración se entere por la campana cuando la lista de entidades certificadoras de Ecuador que usa la firma (`apps/api/certificados/entidades-ecuador.pem`) ya no coincide con la oficial, sin que nada cambie solo. Rama: main. Pruebas: vitest (`apps/api`). Estado: **plan, sin programar** (el usuario pidió primero el plan).

## Specs

- S1 — Pedido del usuario, textual (2026-12-20): «sería eso del aviso con la interfaz no?» → «ok, veamos como queda, primero haz el plan, pero aun no lo programes». Contexto: la lista es una copia fija de abril de 2026 (66 certificados, tomada de la librería oficial de FirmaEC); si una autoridad nueva emite certificados, sus firmas se rechazan con «El certificado no es de una entidad reconocida».
- S2 — Un trabajo del worker compara la lista guardada con la fuente oficial (supuesto: una vez por semana, con el mismo patrón de temporizador del resumen diario) y **no modifica nada**.
- S3 — Si hay diferencias (entidades nuevas en la oficial, o entidades de la nuestra que ya vencieron), avisa a Administración por la campana, con el punto rojo, en una sola frase («Faltan 2 entidades certificadoras en la lista de firmas»). El mismo conjunto de diferencias no se avisa dos veces (clave de deduplicación con la huella de la diferencia).
- S4 — Si la fuente no responde, cambia de formato o falla, el trabajo no avisa ni se cae: registra un `warn` y reintenta a la siguiente vuelta. Con límite de tiempo y de tamaño en la descarga.
- S5 — La lista no se reemplaza sola: actualizarla sigue siendo un cambio de código revisado y probado con un certificado real. El aviso solo dice que hay que hacerlo.
- S6 — Solo corre en producción (en local la lista no se exige). Se puede apagar con una variable de entorno (supuesto: `SIGNATURE_AUTHORITIES_CHECK=off`).
- S7 — Sin pantalla nueva. Una pantalla de «autoridades vigentes» en Configuración queda como idea futura, no se hace ahora.
- S8 — Supuesto a confirmar: el servidor de producción puede salir a internet hacia la fuente oficial.

## Tasks

- [ ] T1 (S2, S8) — investigar la fuente: en el GitLab público de MINTEL (`minka.gob.ec`, proyecto `firmadigital-libreria`, id 400) no encontré archivos `.crt/.pem/.cer` en las primeras páginas del árbol, así que los certificados probablemente vienen dentro del `.jar` publicado o en otro proyecto. Decidir la fuente exacta y su formato (solo lectura, sin tocar código). Si no hay una fuente estable, avisar y replantear (por ejemplo, la lista de entidades acreditadas de ARCOTEL).
- [ ] T2 (S3) — función pura que compara «nuestra lista» con «la oficial» y devuelve entidades que faltan, entidades vencidas y la huella de la diferencia; con pruebas sobre certificados de ejemplo.
- [ ] T3 (S2, S4, S6) — trabajo del worker: descarga con tiempo y tamaño máximos, llama a T2, y guarda en el log; apagable por variable. Patrón: el temporizador del resumen diario en `queue-workers.service.ts`.
- [ ] T4 (S3) — aviso: evento de notificación nuevo para los administradores (`administrators()`), texto en `workflowMessages.ts`, deduplicación por la huella; prueba de que no repite.
- [ ] T5 (S5, S8) — documentar en `AGENTS.md`/`temp/sistema.md` cómo actualizar el archivo cuando llegue el aviso; revisión independiente antes de subir (toca la base de confianza de las firmas).

## Log

- L1 (2026-12-20) — pedido original: ver S1. Se descartó correr el script al abrir cada proceso de sílabos y se descartó el reemplazo automático por riesgo (la lista es la base de confianza de las firmas). Decisión: solo aviso en la campana.
