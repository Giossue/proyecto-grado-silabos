# Lector de documentos combinado: texto e imagen

Objetivo: que DeepSeek lea los documentos de apoyo tan bien como Gemini y a una fracción del precio, dándole el texto de las páginas con texto y la imagen de las que tienen fotos, sin trabarse por límites de tamaño, de salida ni de tiempo. Rama: main. Pruebas: vitest y pruebas reales con DeepSeek.

## Specs

- S1 — Pedido del usuario (2026-12-24), textual: «que maravilla, claro, toca hacer eso entonces, una combinacion, pero una combinacion inteligente, entre que lea, que cuando haya imagen se le de imagen de esa pagina y así, y ojo tenemos que configurar como es que procesa cada cosa para que no se trabe por el min o max del contexto o de inputs u outputs». Viene de las pruebas L15 a L17 de `asistente-docente-costo.md`.
- S2 — Cada página se clasifica al leer el PDF: con texto va como hasta ahora; sin texto (foto o escaneo), o con una imagen importante, va además como imagen. Los logos y membretes que se repiten no cuentan.
- S3 — DeepSeek achica cada imagen a unos 1300 × 1300 píxeles: una foto con más detalle se parte en trozos que se traslapan. Con muchas páginas de imagen, menos trozos por página, hasta un tope por documento.
- S4 — Razonamiento bajo al leer. La salida tiene tope propio y, si aun así una ficha llega cortada, se pide por mitades; un documento largo se arma por tandas de páginas.
- S5 — Si falta la herramienta que mira las páginas, o el PDF no se deja analizar, se lee como hasta ahora. Si DeepSeek no puede interpretar el PDF, se le dan sus páginas como imagen.
- S6 — Las fichas van en su propia fila, para no hacer esperar a los PDF de los sílabos ni a los docentes que conversan.
- S7 — Sin tablas ni columnas nuevas, y sin guardar el texto de los PDF (decisión del 2026-12-22).
- S8 — «DeepSeek para todo»: queda elegido también en local. Gemini sigue disponible en la pantalla y no cambia su forma de leer.

## Tasks

- [x] T1 (S2, S3) — clasificar páginas y sacar sus imágenes (`pdfPictures.ts`), con poppler en la imagen de la API. Commit `3dd9dc22`.
- [x] T2 (S2, S4, S5) — lector de DeepSeek (`deepseekReader.ts`): PDF e imágenes juntos, razonamiento bajo y topes. Commits `3dd9dc22` y `c5326e55`.
- [x] T3 (S4) — ficha por tandas y por mitades. Commits `932cbaec` y `c5326e55`.
- [x] T4 (S6) — fila propia para las fichas, dos a la vez. Commit `932cbaec`.
- [x] T5 (S1–S8) — prueba real, documentación (`temp/sistema.md`) y revisión independiente. Falta subirlo, cuando el usuario lo pida.

## Log

- L1 (2026-12-24) — Límites de DeepSeek Flash según su documentación: contexto 1 M de tokens y salida hasta 384 mil; sin decirle nada razona en «high». Archivos: 100 MB, 1000 páginas, 20 por pedido, 8 MB de texto en total y 120 s para interpretarlos. Imágenes: 600 por pedido, 4096 píxeles por lado si van 15 o más, 1024 tokens cada una como máximo; se pueden subir y citar por identificador. No dice si se pueden mezclar documentos e imágenes en un mensaje: se comprueba en T2.
- L2 (2026-12-24) — Los PDF reales marcaron la regla: el Reglamento lleva el membrete como imagen de fondo en todas las hojas y la Guía es un escaneo comprimido con capas casi vacías a página completa. Cuenta como imagen solo la que ocupa el 10 % de la hoja, pesa 10 KB o más y no se repite detrás del texto. Resultado: Proyecto y Guía, ninguna; Reglamento, la hoja de firmas; el escaneo, todas; la foto de la malla, completa y en 6 trozos.
- L3 (2026-12-24) — Comprobado con la API lo que la documentación no dice: se pueden mezclar un PDF e imágenes en un mensaje, el modo JSON funciona razonando y la caché también cubre las imágenes (108.928 de 109.130 tokens en la segunda tanda), aunque tarda unos segundos en estar lista.
- L4 (2026-12-24) — Prueba real con el código definitivo. Preguntas con respuesta conocida: 24 de 24 (foto de la malla 10, escaneo 8, gráfico, diagrama y tabla 4, Proyecto 2, con la contradicción de los convenios). Fichas: Proyecto, contenidos de 40 de 40 materias y horas de 41 de 41, 110 s; foto de la malla, 46 de 46 casillas con sus cuatro números; archivo de 104 páginas, 3 tandas, 215 s, igual de completo. De punta a punta en una copia de la base, con V4 Pro conversando: 4 de 4.
- L5 (2026-12-24) — Costos en hora normal: ficha del Proyecto 1,7 centavos (Helium 9,8), del Reglamento 0,8 (4,8), del archivo de 104 páginas 4,6; una pregunta, de 0,2 a 1. La tarea gastó 27 centavos, en hora pico.
- L6 (2026-12-24) — Revisión independiente: seis avisos, todos corregidos en `c5326e55` (una tanda fallida tiraba la ficha, un capítulo entre dos tandas se perdía, una falla pasajera se recordaba 7 días, el reparto de imágenes entre documentos, la falta de tiempo recordada como «sin imágenes» y los PDF recortados). Además, tope de 5 pedidos por tanda para que un documento raro no gaste de más.
- L7 (2026-12-24) — En local quedó elegido DeepSeek V4 Pro en alto (S8). No hay migración.
