FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    SSH_HOST_KEY_PATH=/tmp/ssh_host_ed25519_key \
    USE_SHARED_AI_SERVICE=true

RUN groupadd -g 10001 honeypot && \
    useradd -u 10001 -g honeypot -s /usr/sbin/nologin -M honeypot

WORKDIR /app

COPY requirements.container.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=honeypot:honeypot config.py filesystem.py llm_engine.py validator.py responder.py ingestion_client.py server.py ./

USER 10001:10001

EXPOSE 2222

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import os, socket; s = socket.create_connection(('127.0.0.1', int(os.getenv('SSH_BIND_PORT', '2222'))), timeout=3); s.close()"]

CMD ["python", "server.py"]
