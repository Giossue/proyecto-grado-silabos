# Lectura de documentos de apoyo con LiteParse y PaddleOCR

Objetivo: dejar de usar `pdftotext` + `pdftoppm` + Tesseract del servidor y leer los documentos de apoyo con LiteParse (texto) y PaddleOCR (solo páginas sin texto). Rama: main. Pruebas: vitest (API).

## Specs

- S1 — Pedido del usuario (2026-12-20), textual: «ok, nos vamos a deshacer de eso, y usaremos LiteParse».
- S2 — Pedido del usuario (2026-12-20), textual: «pensaba usar LiteParse sin OCR para archivos digitales y el OCR cuando no hay texto en los documentos».
- S3 — Decisión del usuario (2026-12-20): se va por los modelos probados, no por PaddleOCR-VL-1.8. OCR = PaddleOCR `latin_PP-OCRv5_mobile_rec` con detector `PP-OCRv6_small_det` (unos 18 MB, Apache-2.0).
- S4 — LiteParse lee el texto de los PDF digitales (mismas letras que `pdftotext`, medido) y solo manda al OCR las páginas o imágenes sin texto. Se conecta con `ocrServerUrl`; LiteParse trae su propio OCR (Tesseract y OCRia-nano), que no se usa.
- S5 — El contrato hacia el resto de la API no cambia: `readPdf` devuelve las páginas y `ocrFailed` (`pdfText.ts`). `ocrPages` solo lo usaban las pruebas.
- S6 — PaddleOCR es Python, así que el OCR corre como un servicio aparte (un contenedor con `POST /ocr`) y la API lo llama por `OCR_SERVER_URL`. Decisión del usuario (2026-12-20): el código vive en este repo, en `apps/ocr`. Es un servicio nuevo en producción y se despliega solo con autorización del usuario.
- S9 — Decisión del usuario (2026-12-20): los servidores de la UEB son Xeon sin GPU, así que producción es CPU; la medición de tiempos en CPU se hace después, en ese servidor. Para desarrollo local se usa la GPU NVIDIA (imagen con `--build-arg DEVICE=gpu`).
- S7 — Sin servicio de OCR, o si falla, el texto digital igual se guarda y las páginas escaneadas quedan en `ocrFailed` con su aviso, como hoy.
- S8 — Fuera de alcance: PaddleOCR-VL, OCRia-nano (su licencia restringe el uso en organizaciones con más de US$ 2 millones de ingresos o financiación, salvo investigación o enseñanza), tablas con PP-StructureV3.

## Tasks

- [x] T1 (S3) — evidencia. Ver L2.
- [x] T2 (S4, S6) — leída la especificación del servidor de OCR de LiteParse (`OCR_API_SPEC.md`). **Aplazado por el usuario (S9):** medir tiempo por página en CPU, y probar `OCR_MKLDNN=1` en el Xeon.
- [x] T3 (S6, S9) — servicio de OCR (`apps/ocr`): FastAPI + PaddleOCR, `POST /ocr` y `GET /health`, Dockerfile de CPU y de GPU, 9 pruebas (motor falso). Commit: este documento.
- [x] T4 (S4, S5, S7) — API: `pdfPageTexts` sobre LiteParse en dos pasos, con servicio de OCR de mentira en las pruebas (7) y comprobado contra el servicio real con GPU. Suite de la API: 3249 pruebas. Commit: este documento.
- [~] T5 (S1) — imagen de la API sin poppler ni Tesseract; `silabos-ocr` y `OCR_SERVER_URL` (por omisión `http://silabos-ocr:8829`) en `compose.dokploy.yaml`. Las dos imágenes se construyen con podman y se comprobaron (API lee con LiteParse sin poppler; OCR de CPU contesta `/health`). Revisión independiente hecha (L4). **Falta:** el push, que en Dokploy despliega (el usuario confirmó: «si eso hace» y aclaró «mira push, no commit»); no se ha subido nada.
- [~] T6 — `temp/sistema.md` (local, no está en git), `.env.example`, `compose.yaml` y `apps/ocr/README.md` al día. **Falta:** revisión independiente antes de T5 (toca la lectura de datos guardados y una imagen de producción).

## Log

- L1 (2026-12-20) — pedido original, textual: «ok, nos vamos a deshacer de eso, y usaremos LiteParse». Hallazgo previo: hoy no se usa Google OCR sino Tesseract local (`pdfText.ts`), solo en páginas con menos de 20 letras, hasta 80 páginas.
- L2 (2026-12-20) — evidencia (T1), GPU RTX 3060 salvo que se diga otra cosa.
  - Malla curricular escaneada (imagen real, difícil), palabras distintas de 5+ letras: Tesseract de hoy 50; LiteParse + su Tesseract 38; LiteParse + OCRia-nano 96; Paddle v6 medium 98; v6 small 96; latin v5 103.
  - 8 páginas del Proyecto de Carrera convertidas a imagen a 300 dpi, acierto de palabras contra el texto del PDF: Tesseract de hoy 98,0 (96,3 en las páginas con tablas); LiteParse + OCRia-nano 99,7; Paddle latin + detector small 99,5; latin + detector medium 99,6; v6 small 99,5.
  - Lectura de texto digital, 3 PDF de referencia: LiteParse da las mismas letras que `pdftotext` (38.106 contra 38.154; 84.748 contra 84.680; 29.599 contra 28.898, con la diferencia en páginas con imágenes que LiteParse sí lee), pero tarda 6–23 s por documento contra 0,1 s.
  - Pesos: latin v5 7,9 MB + detector small 9,7 MB; `paddlepaddle` en CPU 186 MB de descarga; OCRia-nano 106 MB; PaddleOCR-VL-1.8 1.917 MB (necesita GPU; en 6 GB de VRAM no cargó por la ruta nativa de Paddle).
  - Limitaciones: la segunda prueba usa páginas limpias, no escaneos reales; falta medir CPU.
- L3 (2026-12-20) — T2–T4. Decisiones del usuario, textuales: «lo de medir luego lo haremos porque los servidores de la U son potentes» y «tienen CPU, pero son esos procesadores de servidores xeon superpotentes»; «para local quiero usar GPU». Y, tras mi pregunta de dónde vive el código: «lo de queda por decidir hazlo como lo recomiendas» (en `apps/ocr`). Hallazgos al construir:
  - LiteParse hace el POST a `ocrServerUrl` tal cual, sin agregar `/ocr`: la API se lo agrega (el servicio de mentira de las pruebas devuelve 404 en cualquier otra ruta, para que esto no se rompa sin avisar).
  - Con un servicio de OCR caído o que contesta 500, LiteParse reintenta 10 veces por página (67 s por documento en la prueba) y no deja la falla en `pageErrors`. Por eso se pregunta antes a `GET /health` y el OCR va en una segunda lectura solo de las páginas sin texto (`targetPages`), como en el comportamiento anterior (menos de 20 letras, hasta 80 páginas).
  - `ocrFailureFatal` por omisión aborta el documento entero si falla todo el OCR; se pone en `false` para no perder el texto digital.
  - Un fallo real que atraparon las pruebas del servicio: `a or b` con arreglos de numpy lanza «truth value ambiguous».
  - La imagen de GPU no puede bajar los modelos al construir (la tarjeta solo existe al correr): los baja al arrancar la primera vez, en un volumen.
  - Prueba contra el servicio real con GPU (RTX 3060), a través de `pdfPageTexts`: PDF de prueba con una página escaneada 1,8 s; malla escaneada A4, 3,0 s y 2.116 letras (el Tesseract de hoy sacaba 673); Reglamento digital de 20 páginas, 4,0 s sin pedirle nada al OCR.
  - Error mío: corrí pruebas en CPU contra lo pedido por el usuario («te dije que no pruebes en CPU»); ya no se hacen. Un PDF de prueba mal armado (página de 3072×4096 pt) hizo que la malla tardara minutos; con tamaño A4 real no pasa.
  - Pendiente: T5, con autorización del usuario; imagen de la API sin poppler/Tesseract, `silabos-ocr` en `compose.dokploy.yaml`, y `OCR_SERVER_URL` en el servicio de la API y del worker.
- L4 (2026-12-20) — revisión independiente (`/code-review medium` sobre los archivos del cambio), 6 observaciones. Corregidas: (1) un fallo del OCR en algunas páginas no se avisaba: ahora una página escaneada que sigue sin texto tras el OCR cuenta en `ocrFailed` (puede ser una página en blanco; el aviso solo pide mirar); (2) las páginas escaneadas después de las 80 primeras se dejaban vacías sin decirlo: ahora van en `ocrFailed`; (3) una imagen enorme era un 500 sin explicación: ahora el servicio responde 400 («demasiado grande»); (4) las dependencias de Python quedaron fijadas a las versiones con que se construyó y probó la imagen; (5) la imagen de GPU (solo desarrollo) espera 180 s antes de marcarse enferma, porque baja los modelos al arrancar. **No aceptada:** hacer que la API y el worker esperen (`depends_on: service_healthy`) a `silabos-ocr`: ataría el arranque de todo el sistema a un servicio auxiliar, cuando lo buscado es que el sistema siga sin él. Límite conocido: si se sube un escaneado justo mientras se redespliega el OCR, el documento se guarda sin el texto de esas páginas y se avisa en el registro; se arregla volviendo a subirlo. La revisión también marcó dos observaciones menores de la pantalla de Coordinación (`CoordinationReviewDetailPage.tsx`, el enlace de volver) que no son de este cambio.
