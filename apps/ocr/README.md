# OCR de sílabos UEB

Servicio que lee el texto de las páginas escaneadas de los documentos de apoyo. La API lo llama por LiteParse
(`OCR_SERVER_URL`) solo para las páginas que no tienen texto propio. Cumple la API de servidor de OCR de LiteParse:
`POST /ocr` con la imagen en `file`; devuelve `{"results": [{"text", "bbox", "confidence", "polygon"}]}`.
`GET /health` contesta cuando los modelos ya están cargados.

Motor: PaddleOCR con el reconocedor `latin_PP-OCRv5_mobile_rec` y el detector `PP-OCRv6_small_det` (unos 18 MB,
Apache-2.0), siempre en español: el campo `language` de la API se ignora. El servidor parte del de ejemplo de LiteParse
(Apache-2.0, `run-llama/liteparse`, carpeta `ocr/paddleocr`).

## Imagen

Contexto de construcción: esta carpeta. En la imagen de CPU los modelos se bajan al construir, para que el servicio arranque sin internet; la de GPU los baja al arrancar la primera vez (la tarjeta no existe al construir).

```bash
# Producción: CPU
podman build -t silabos-ocr:cpu apps/ocr

# Desarrollo con tarjeta NVIDIA (añade unos 6 GB de CUDA)
podman build --build-arg DEVICE=gpu -t silabos-ocr:gpu apps/ocr
podman run -d --name silabos-ocr-dev --restart unless-stopped -p 8829:8829 \
  --device nvidia.com/gpu=all --security-opt=label=disable \
  -v silabos-ocr-modelos:/home/ocr/.paddlex silabos-ocr:gpu
```

Y en `.env.local` de la raíz: `OCR_SERVER_URL=http://localhost:8829`.

## Variables

| Variable | Por omisión | Qué hace |
|---|---|---|
| `OCR_DEVICE` | `cpu` (la imagen `gpu` pone `gpu`) | Dónde corre Paddle |
| `OCR_MKLDNN` | `0` | `1` enciende oneDNN (aceleración para CPU Intel). Está apagado porque Paddle 3.3.1 falla con estos modelos al encenderlo en la prueba hecha; probar de nuevo al medir en el servidor |
| `OCR_DET_LIMIT_SIDE_LEN` | sin tope | Tope en píxeles al lado largo que ve el detector; baja el tiempo de páginas muy grandes |
| `OCR_CPU_THREADS` | los de Paddle | Hilos de CPU |

## Pruebas

```bash
pip install -r requirements-dev.txt   # sin Paddle: las pruebas usan un motor falso
pytest
```
