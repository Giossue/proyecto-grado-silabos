# Aviso cuando la lista de entidades certificadoras queda desactualizada

Objetivo: que Administración se entere por la campana cuando la lista de entidades certificadoras de Ecuador que usa la firma (`apps/api/certificados/entidades-ecuador.pem`) ya no coincide con la oficial, sin que nada cambie solo. Rama: main. Pruebas: vitest (`apps/api`). Estado: **hecho** (2026-12-26).

## Specs

- S1 — Pedido del usuario, textual (2026-12-20): «sería eso del aviso con la interfaz no?» → «ok, veamos como queda, primero haz el plan, pero aun no lo programes». Contexto: la lista es una copia fija de abril de 2026 (66 certificados, tomada de la librería oficial de FirmaEC); si una autoridad nueva emite certificados, sus firmas se rechazan con «El certificado no es de una entidad reconocida».
- S2 — Un trabajo del worker compara la lista guardada con la fuente oficial (supuesto: una vez por semana, con el mismo patrón de temporizador del resumen diario) y **no modifica nada**.
- S3 — Si faltan entidades de la oficial o sobran en la nuestra, avisa a Administración por la campana, en una sola frase y una sola vez por diferencia. Los certificados vencidos no cuentan: no pueden emitir una firma que se acepte.
- S4 — Si la fuente no responde, cambia de formato o falla, el trabajo no avisa ni se cae: registra un `warn` y reintenta a la siguiente vuelta. Con límite de tiempo y de tamaño en la descarga.
- S5 — La lista no se reemplaza sola: actualizarla sigue siendo un cambio de código revisado y probado con un certificado real. El aviso solo dice que hay que hacerlo.
- S6 — Solo corre en producción (en local la lista no se exige). Se puede apagar con una variable de entorno (supuesto: `SIGNATURE_AUTHORITIES_CHECK=off`).
- S7 — Pantalla «Entidades de firma» en el menú de Administración: lista de entidades con su vigencia, resultado de la comparación y «Comprobar ahora» (pedido del usuario, 2026-12-26). No permite cambiar la lista.
- S8 — La fuente es la rama `master` del repositorio público `mintel/ge/firmaec/firmadigital-libreria` (minka.gob.ec): los certificados van como texto en `certificate/ec/*/cert/*.java`. Supuesto a confirmar: producción puede salir a internet hacia ella.

## Tasks

- [x] T1 (S2, S8) — investigar la fuente: en el GitLab público de MINTEL (`minka.gob.ec`, proyecto `firmadigital-libreria`, id 400) no encontré archivos `.crt/.pem/.cer` en las primeras páginas del árbol, así que los certificados probablemente vienen dentro del `.jar` publicado o en otro proyecto. Decidir la fuente exacta y su formato (solo lectura, sin tocar código). Si no hay una fuente estable, avisar y replantear (por ejemplo, la lista de entidades acreditadas de ARCOTEL).
- [x] T2 (S3) — función pura que compara «nuestra lista» con «la oficial» y devuelve entidades que faltan, entidades vencidas y la huella de la diferencia; con pruebas sobre certificados de ejemplo.
- [x] T3 (S2, S4, S6) — trabajo del worker: descarga con tiempo y tamaño máximos, llama a T2, y guarda en el log; apagable por variable. Patrón: el temporizador del resumen diario en `queue-workers.service.ts`.
- [x] T4 (S3) — aviso: evento de notificación nuevo para los administradores (`administrators()`), texto en `workflowMessages.ts`, deduplicación por la huella; prueba de que no repite.
- [x] T5 (S5, S8) — documentar en `AGENTS.md`/`temp/sistema.md` cómo actualizar el archivo cuando llegue el aviso; revisión independiente antes de subir (toca la base de confianza de las firmas).

## Log

- L1 (2026-12-20) — pedido original: ver S1. Se descartó correr el script al abrir cada proceso de sílabos y se descartó el reemplazo automático por riesgo (la lista es la base de confianza de las firmas). Decisión: solo aviso en la campana.
- L2 (2026-12-26) — el usuario, textual: «ok, hazlo, me interesa tener eso, sería entonces algo dentro de la interfaz, para que lo revise admin». Con la fuente real: 65 de 65 certificados iguales, versión 5.2.0. Se quitó el certificado de una persona que trae la fuente. Pendiente: ver en producción que el servidor alcanza la fuente («Comprobar ahora»).
- L3 (2027-01-01) — en producción «Comprobar ahora» mostró «No se pudo comprobar la lista de entidades». Desde local la fuente respondió 200 en 8, 12, 18 y 33 s; la espera era de 30 s. Se amplió a 2 minutos. No se revisó el log del servidor, así que la causa es probable, no confirmada.
