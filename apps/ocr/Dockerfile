# Servicio de OCR (PaddleOCR en CPU) para la lectura de documentos de apoyo. Contexto de construcción: apps/ocr.
FROM python:3.12-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --uid 1000 ocr

WORKDIR /app
# DEVICE=cpu (por omisión, el de producción) o DEVICE=gpu (desarrollo con tarjeta NVIDIA: añade unos 6 GB de CUDA).
ARG DEVICE=cpu
ENV OCR_DEVICE=${DEVICE}
COPY requirements.txt .
RUN if [ "$DEVICE" = "gpu" ]; then \
      pip install --no-cache-dir paddlepaddle-gpu==3.3.1 -i https://www.paddlepaddle.org.cn/packages/stable/cu126/; \
    else \
      pip install --no-cache-dir paddlepaddle==3.3.1; \
    fi \
  && pip install --no-cache-dir -r requirements.txt
# La imagen pesa 1,7 GB y no se puede adelgazar quitando paquetes: PaddleX comprueba por nombre que estén
# instalados `opencv-contrib-python`, `pandas` y `modelscope`, y sin ellos (o con OpenCV «headless») no arranca.

COPY server.py .
USER ocr
# Los modelos (unos 18 MB) se bajan al construir la imagen, para que el servicio arranque sin internet.
# Con GPU no se puede: la tarjeta solo existe cuando el contenedor corre. Esa imagen (solo desarrollo) los baja
# al arrancar por primera vez y conviene guardarlos en un volumen (`-v silabos-ocr-modelos:/home/ocr/.paddlex`).
RUN if [ "$DEVICE" = "cpu" ]; then python -c "from server import build_engine; build_engine()"; fi

EXPOSE 8829
HEALTHCHECK --interval=10s --timeout=5s --start-period=180s --retries=10 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8829/health', timeout=4)"]
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8829"]
