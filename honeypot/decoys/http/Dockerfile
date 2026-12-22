FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN groupadd -g 10002 honeypot && \
    useradd -u 10002 -g honeypot -s /usr/sbin/nologin -M honeypot

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=honeypot:honeypot config.py ingestion_client.py server.py ./

USER 10002:10002

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen(f\"http://127.0.0.1:{os.getenv('HTTP_BIND_PORT', '8080')}/\", timeout=3)"]

CMD ["python", "server.py"]
