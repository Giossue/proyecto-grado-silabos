# Nuevo flujo de revisión

Objetivo: cambiar el orden de revisión y dejar la firma del docente al final. Rama: main. Pruebas: vitest.

## Specs

- S1 — Pedido actualizado del usuario (2026-11-30): docente envía sin firmar → Biblioteca firma o devuelve → Coordinación firma o devuelve → docente firma al final.
- S2 — Biblioteca y Coordinación solicitan correcciones al docente. Tras corregir, el docente reenvía: si la pidió Biblioteca, vuelve a Biblioteca; si la pidió Coordinación, sigue la ruta elegida por Coordinación (Biblioteca o Coordinación directamente). La comunicación de la corrección es entre docente y quien la solicitó.
- S3 — La firma final corresponde a la versión aprobada. Si se modifica una versión firmada, la nueva requiere firma.
- S4 — Coordinación y Biblioteca firman con certificado .p12 al aprobar: «Todos firman con p12».
- S5 — La verificación de Biblioteca conservada tras una corrección directa sigue vinculada a la revisión que firmó; no se presenta como firma de la versión nueva.

## Tasks

- [ ] T1 (S1–S5) — Persistir la ruta de reenvío elegida por Coordinación y conservar referencias a las verificaciones anteriores sin trasladar firmas entre revisiones.
- [ ] T2 (S1–S5) — Separar envío sin firma, aprobación de Coordinación y firma final docente; generar documentos solo al terminar. Mantener compatibles las revisiones existentes.
- [ ] T3 (S1–S5) — Adaptar pantallas, listas, avisos y documentación; permitir a Coordinación elegir el destino de la corrección.
- [ ] T4 (S1–S5) — Verificar el ciclo completo, ambas rutas de corrección, firmas y compatibilidad de datos existentes.

## Log

- L1 (2026-11-30) — El usuario aceptó el flujo propuesto. Se consultó si Coordinación y Biblioteca deben firmar al aprobar; la respuesta condiciona el tratamiento de sus aprobaciones y firmas.
- L2 (2026-11-30) — El usuario respondió: «Sí, ambos firman al aprobar. Todos firman con p12».
- L3 (2026-11-30) — La firma actual de Coordinación queda ligada a la huella de la revisión completa. Se preguntó cómo conciliarla con S2 cuando Biblioteca pide corregir la bibliografía; no se cambió el comportamiento mientras está pendiente la respuesta.
- L4 (2026-11-30) — El usuario eligió «Conservar su aprobación anterior y enviar a Biblioteca». La firma sigue vinculada a la versión anterior; la aprobación se conserva cuando solo cambia la bibliografía. Sustituido por L5.
- L5 (2026-11-30) — El usuario cambió el orden: «Docente envia sin firmar», «Bibliotecario firma o devuelve», «Si biblioteca está bien va a coordinador», «Coordinador firma si está bien», y ante una corrección Coordinación puede elegir si reinicia en Biblioteca o vuelve directamente a Coordinación. «cuando coordinador apruebe, ahi docente firma».
- L6 (2026-11-30) — Situación técnica actual: Coordinación marca el sílabo aprobado y encola la exportación en `reviewApproval.ts`; el envío docente crea y firma la revisión en `submission.ts`. La verificación heredada de Biblioteca ya existe, pero se decide por comparación de bibliografía y debe sustituirse por la elección explícita de Coordinación. Antes de cambiarlo hay que conservar el significado de las revisiones ya enviadas y aprobadas.
- L7 (2026-11-30) — El usuario aclaró que si Coordinación pide correcciones, el sílabo vuelve al docente y la comunicación es entre docente y coordinador. La ruta elegida determina el destino después de que el docente corrija y reenvíe.
- L8 (2026-11-30) — `firmas_silabo` tiene una restricción única por sílabo y rol y `signDecision` consulta por sílabo; impide firmar revisiones nuevas sin borrar firmas anteriores. Es necesario cambiar la unicidad y las consultas para que sean por revisión y rol, manteniendo la relación explícita con la verificación de Biblioteca heredada.
- L9 (2026-11-30) — Preparada la migración `20261130120000_firmas_por_revision_y_destino` para guardar una firma por revisión y rol y el destino opcional de corrección; esquema validado con `npx prisma validate`. La migración no se ha aplicado y la aplicación todavía usa el flujo anterior. Quedan pendientes todas las tareas de integración y verificación.
- L10 (2026-11-30) — Preparación parcial de T1: la solicitud de corrección admite `correction_destination`, lo guarda y el reenvío respeta la elección; las firmas comprueban la revisión. Pasan 46 pruebas puntuales y TypeScript de API. Todavía falta el formulario, la firma final y el resto del ciclo; no aplicar ni desplegar los cambios parciales. La skill `modern-web-guidance`, exigida por AGENTS.md para el formulario, no apareció en los directorios de skills disponibles; se solicitó su ubicación o autorización para continuar sin ella.
- L11 (2026-11-30) — El usuario indicó «Mira como está pues ahora hecho para que entiendas, y ya»; se siguieron los componentes existentes. Implementados envío sin firma, firma de Biblioteca y Coordinación, aviso al docente y firma final antes de exportar. Coordinación elige el destino del reenvío al docente. La verificación heredada guarda la revisión de origen de la firma; el documento señala esa revisión. Las revisiones antiguas conservan su flujo mediante `firma_docente_final = false`. Se actualizó la prueba de ciclo de Playwright, pero no se ejecutó por faltar `E2E_PASSWORD`, `E2E_P12_PASSWORD` y `E2E_SCRATCH_DIR`.
- L12 (2026-11-30) — Verificación: suites completas web 205 archivos / 1467 pruebas, shared 17 / 166; API 184 archivos / 2784 pruebas pasaron y un archivo falló por una expectativa SQL antigua, corregida y verificada sola. Luego pasaron 91 pruebas puntuales de API, TypeScript de API y web, ESLint de rutas modificadas y `prisma validate`. La migración se aplicó correctamente en una copia temporal de PostgreSQL que se eliminó después; no se aplicó a la base original. No se hizo commit ni push; falta revisión independiente y prueba de extremo a extremo antes de subir.
