FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN groupadd -g 10003 honeypot && \
    useradd -u 10003 -g honeypot -s /usr/sbin/nologin -M honeypot

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=honeypot:honeypot config.py mysql_protocol.py synthetic_db.py ingestion_client.py server.py ./

USER 10003:10003

EXPOSE 3306

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import os, socket; s = socket.create_connection(('127.0.0.1', int(os.getenv('DB_BIND_PORT', '3306'))), timeout=3); s.close()"]

CMD ["python", "server.py"]
