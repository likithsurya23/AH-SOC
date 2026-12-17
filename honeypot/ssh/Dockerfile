FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN groupadd -g 10001 honeypot && \
    useradd -u 10001 -g honeypot -s /usr/sbin/nologin -M honeypot

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=honeypot:honeypot config.py filesystem.py llm_engine.py validator.py responder.py ingestion_client.py server.py ./

USER 10001:10001

EXPOSE 2222

CMD ["python", "server.py"]
