"""Servicio de OCR para LiteParse.

Implementa la API que LiteParse espera de un servidor de OCR (`POST /ocr`: imagen en `file`, líneas con
su caja en `results`) sobre PaddleOCR. Parte del servidor de ejemplo de LiteParse (Apache-2.0,
run-llama/liteparse, carpeta ocr/paddleocr), con el modelo fijo para español y sin cambiar de idioma.

Modelos (los que se probaron con documentos de la carrera): reconocedor `latin_PP-OCRv5_mobile_rec` y
detector `PP-OCRv6_small_det`, unos 18 MB entre los dos, licencia Apache-2.0.
"""

import io
import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from typing import Any, Protocol

import numpy as np
from fastapi import FastAPI, File, UploadFile
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError

DETECTOR = "PP-OCRv6_small_det"
RECOGNIZER = "latin_PP-OCRv5_mobile_rec"

logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s: %(message)s")
log = logging.getLogger("ocr")


class Engine(Protocol):
    def predict(self, image: np.ndarray) -> list[Any]: ...


def build_engine() -> Engine:
    """Carga PaddleOCR. Se importa aquí para que las pruebas del servicio no necesiten Paddle."""
    from paddleocr import PaddleOCR

    options: dict[str, Any] = dict(
        text_detection_model_name=DETECTOR,
        text_recognition_model_name=RECOGNIZER,
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        # El motor oneDNN de Paddle 3.3 falla con estos modelos en CPU ("ConvertPirAttribute2RuntimeAttribute").
        enable_mkldnn=os.environ.get("OCR_MKLDNN", "0") == "1",
    )
    limit = os.environ.get("OCR_DET_LIMIT_SIDE_LEN", "")
    if limit not in ("", "0"):
        # Tope al lado largo que ve el detector: las páginas escaneadas grandes tardan mucho en CPU.
        options["text_det_limit_side_len"] = int(limit)
        options["text_det_limit_type"] = "max"
    if os.environ.get("OCR_DEVICE", "cpu") == "gpu":
        options["device"] = "gpu:0"
    threads = os.environ.get("OCR_CPU_THREADS")
    if threads:
        options["cpu_threads"] = int(threads)
    return PaddleOCR(**options)


def _list(value: Any) -> list[Any]:
    """Los resultados de Paddle traen arreglos de numpy: se pasan a listas, y lo que falte queda vacío."""
    if value is None:
        return []
    return list(value.tolist() if hasattr(value, "tolist") else value)


def lines_of(result: Any) -> list[dict[str, Any]]:
    """Convierte el resultado de PaddleOCR 3.x a las líneas de la API de LiteParse."""
    data = result.get("res", result) if isinstance(result, dict) else result
    get = data.get if isinstance(data, dict) else lambda key, default=None: getattr(data, key, default)
    texts = _list(get("rec_texts", None))
    scores = _list(get("rec_scores", None))
    boxes = _list(get("rec_boxes", None))
    # Los polígonos salen como `rec_polys`; en algunas versiones, como `dt_polys`.
    polygons = _list(get("rec_polys", None))
    if not polygons:
        polygons = _list(get("dt_polys", None))

    lines: list[dict[str, Any]] = []
    for index, text in enumerate(texts):
        polygon = None
        if index < len(polygons) and len(polygons[index]) == 4 and all(len(point) == 2 for point in polygons[index]):
            polygon = [[float(point[0]), float(point[1])] for point in polygons[index]]
        box = [float(number) for number in boxes[index]] if index < len(boxes) else [0.0, 0.0, 0.0, 0.0]
        if polygon is not None and box == [0.0, 0.0, 0.0, 0.0]:
            xs, ys = [point[0] for point in polygon], [point[1] for point in polygon]
            box = [min(xs), min(ys), max(xs), max(ys)]
        line: dict[str, Any] = {"text": text, "bbox": box, "confidence": float(scores[index]) if index < len(scores) else 0.0}
        if polygon is not None:
            line["polygon"] = polygon
        lines.append(line)
    return lines


def create_app(engine: Engine | None = None, preload: bool = False) -> FastAPI:
    state: dict[str, Any] = {"engine": engine}
    # El predictor de Paddle no es seguro entre hilos: una página a la vez.
    lock = threading.Lock()

    def current() -> Engine:
        with lock:
            if state["engine"] is None:
                state["engine"] = build_engine()
            return state["engine"]

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # Al arrancar se cargan los modelos, para que la primera página no pague la carga y `/health` solo
        # conteste cuando el servicio ya puede leer.
        if preload:
            current()
        yield

    app = FastAPI(title="OCR de sílabos UEB", lifespan=lifespan)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "healthy"}

    # `def` y no `async def`: el OCR bloquea, así que FastAPI lo corre en su grupo de hilos.
    @app.post("/ocr")
    def ocr(file: UploadFile = File(...)) -> JSONResponse:
        # El campo `language` de la API se ignora: el modelo es siempre el de escritura latina (español).
        try:
            image = Image.open(io.BytesIO(file.file.read()))
            image = image.convert("RGB")
        except Image.DecompressionBombError as error:
            return JSONResponse({"error": f"La imagen es demasiado grande: {error}"}, status_code=400)
        except (UnidentifiedImageError, OSError) as error:
            return JSONResponse({"error": f"No es una imagen válida: {error}"}, status_code=400)
        try:
            ocr_engine = current()
            started = time.monotonic()
            with lock:
                results = ocr_engine.predict(np.array(image))
        except Exception as error:  # noqa: BLE001 - el motor puede fallar de muchas formas; se responde 500 con el motivo
            log.exception("El OCR falló")
            return JSONResponse({"error": str(error)}, status_code=500)
        lines = lines_of(results[0]) if results else []
        # Cuánto tarda cada página: es lo que dirá si el servidor aguanta los escaneos.
        log.info("Página de %dx%d px: %d líneas en %.1f s", image.width, image.height, len(lines), time.monotonic() - started)
        return JSONResponse({"results": lines})

    return app


app = create_app(preload=True)
