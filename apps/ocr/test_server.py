import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from server import create_app, lines_of


class FakeEngine:
    """Responde como PaddleOCR 3.x: una lista con un resultado por imagen."""

    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.images = []

    def predict(self, image):
        self.images.append(image)
        if self.error:
            raise self.error
        return self.result if self.result is not None else [{"res": {"rec_texts": [], "rec_scores": [], "rec_boxes": []}}]


def png(color="white", size=(40, 20)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="PNG")
    return buffer.getvalue()


def post(client, content=None, **fields):
    return client.post("/ocr", files={"file": ("pagina.png", png() if content is None else content, "image/png")}, data=fields)


PAGE = [
    {
        "res": {
            "rec_texts": ["Reglamento de evaluación", "El examen pesa 30 %"],
            "rec_scores": np.array([0.98, 0.91]),
            "rec_boxes": np.array([[10, 20, 200, 40], [10, 50, 250, 70]]),
            "rec_polys": np.array([[[10, 20], [200, 20], [200, 40], [10, 40]], [[10, 50], [250, 50], [250, 70], [10, 70]]]),
        }
    }
]


def test_devuelve_cada_linea_con_su_caja_y_su_confianza():
    client = TestClient(create_app(FakeEngine(PAGE)))

    response = post(client)

    assert response.status_code == 200
    assert response.json() == {
        "results": [
            {"text": "Reglamento de evaluación", "bbox": [10.0, 20.0, 200.0, 40.0], "confidence": 0.98, "polygon": [[10.0, 20.0], [200.0, 20.0], [200.0, 40.0], [10.0, 40.0]]},
            {"text": "El examen pesa 30 %", "bbox": [10.0, 50.0, 250.0, 70.0], "confidence": 0.91, "polygon": [[10.0, 50.0], [250.0, 50.0], [250.0, 70.0], [10.0, 70.0]]},
        ]
    }


def test_entrega_al_motor_la_imagen_en_rgb_aunque_llegue_en_gris():
    engine = FakeEngine(PAGE)
    buffer = io.BytesIO()
    Image.new("L", (30, 10), 128).save(buffer, format="PNG")

    post(TestClient(create_app(engine)), content=buffer.getvalue())

    assert engine.images[0].shape == (10, 30, 3)


def test_ignora_el_idioma_que_pide_liteparse_porque_el_modelo_es_el_de_español():
    engine = FakeEngine(PAGE)
    client = TestClient(create_app(engine))

    assert post(client, language="eng").status_code == 200
    assert post(client, language="zh").status_code == 200
    assert len(engine.images) == 2


def test_sin_texto_devuelve_una_lista_vacia():
    assert post(TestClient(create_app(FakeEngine()))).json() == {"results": []}


def test_un_archivo_que_no_es_imagen_es_un_400_con_su_motivo():
    response = post(TestClient(create_app(FakeEngine(PAGE))), content=b"esto no es una imagen")

    assert response.status_code == 400
    assert "imagen" in response.json()["error"]


def test_una_imagen_demasiado_grande_es_un_400_y_no_un_500(monkeypatch):
    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 100)
    response = post(TestClient(create_app(FakeEngine(PAGE))), content=png(size=(100, 100)))

    assert response.status_code == 400
    assert "grande" in response.json()["error"]


def test_si_el_motor_falla_responde_500_con_el_error_y_sigue_vivo():
    client = TestClient(create_app(FakeEngine(error=RuntimeError("sin memoria"))))

    response = post(client)

    assert response.status_code == 500
    assert response.json() == {"error": "sin memoria"}
    assert client.get("/health").json() == {"status": "healthy"}


def test_si_una_caja_viene_en_ceros_la_saca_del_poligono():
    lines = lines_of({"res": {"rec_texts": ["a"], "rec_scores": [0.5], "rec_boxes": [[0, 0, 0, 0]], "rec_polys": [[[5, 6], [15, 6], [15, 12], [5, 12]]]}})

    assert lines[0]["bbox"] == [5.0, 6.0, 15.0, 12.0]


def test_el_motor_se_carga_una_sola_vez_y_solo_cuando_hace_falta(monkeypatch):
    built = []

    def fake_build():
        built.append(1)
        return FakeEngine(PAGE)

    monkeypatch.setattr("server.build_engine", fake_build)
    client = TestClient(create_app())

    assert client.get("/health").status_code == 200
    assert built == []
    post(client)
    post(client)
    assert built == [1]


def test_con_precarga_el_motor_se_carga_al_arrancar_y_no_al_primer_pedido(monkeypatch):
    built = []
    monkeypatch.setattr("server.build_engine", lambda: built.append(1) or FakeEngine(PAGE))

    with TestClient(create_app(preload=True)) as client:
        assert built == [1]
        assert post(client).status_code == 200
    assert built == [1]
