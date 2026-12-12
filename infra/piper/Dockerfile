FROM docker.io/library/python:3.12-slim

ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PYTHONUNBUFFERED=1

RUN pip install "piper-tts[http]==1.9.1" \
  && python -m piper.download_voices --data-dir /voices es_MX-claude-high \
  && chmod -R a+rX,a-w /voices

USER nobody
EXPOSE 5000
CMD ["python", "-m", "piper_tts.http_server", "-m", "es_MX-claude-high", "--data-dir", "/voices", "--host", "0.0.0.0", "--port", "5000"]
