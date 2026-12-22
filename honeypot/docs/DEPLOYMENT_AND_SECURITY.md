# AH-Server Deployment & Security Guide

## 1. Production Docker Deployment (with NGINX & HTTPS)

1. Place TLS certificates at `deploy/certs/server.crt` and `deploy/certs/server.key`.
2. Copy `.env.example` to `.env` and set strong, unique values for:
   - `INTERNAL_INGESTION_SECRET`
   - `SOC_API_KEY`, `SOC_SHARED_SECRET`
   - `CONSOLE_READONLY_API_KEY`, `CONSOLE_ACCESS_TOKEN`, `CONSOLE_SESSION_SECRET`
   - `WS_TICKET_SECRET`
3. Build and start the stack:
   ```bash
   docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
   ```
4. Build the isolated decoy images (if running Docker-managed decoys):
   ```bash
   docker build -t ah-honeypot-ssh:latest ./honeypot/decoys/ssh
   docker build -t ah-honeypot-http:latest ./honeypot/decoys/http
   docker build -t ah-honeypot-database:latest ./honeypot/decoys/database
   ```

## 2. Security Controls Summary

- **Credential Separation**: `SOC_API_KEY` (admin), `CONSOLE_READONLY_API_KEY` (read-only console), and per-decoy `ahd_*` ingestion tokens (`ingestion_token_hash` in SQLite).
- **Zero Browser Secret Exposure**: All console API calls route through Next.js `/api/console/[...path]` with `HttpOnly` signed cookies; WebSockets use 60-second ephemeral HMAC tickets (`POST /api/integration/soc/ws-ticket`).
- **Credential Rotation**: Zero-downtime rotation supported via `SOC_API_KEY_PREVIOUS`, `SOC_SHARED_SECRET_PREVIOUS`, `INTERNAL_INGESTION_SECRET_PREVIOUS`, and `POST /api/decoys/{decoy_id}/rotate-token`.
- **Container Isolation**: Decoys run with `privileged=False`, `cap_drop=["ALL"]`, `no-new-privileges:true`, `pids_limit`, CPU/memory limits, isolated `ah-decoy-isolated` network (`internal=True`), and no Docker socket mount.
- **Untrusted Input Handling**: All attacker payloads are sanitized, size-bounded, redacted (`Authorization`, `Cookie`, `password=`, private keys, AWS keys), and rendered strictly as text nodes in React JSX.

## 3. Backup & Recovery

- **Linux/macOS**:
  ```bash
  ./honeypot/scripts/backup.sh ./honeypot/storage/backups
  ./honeypot/scripts/restore.sh ./honeypot/storage/backups/<timestamp>
  ```
- **Windows (PowerShell)**:
  ```powershell
  .\honeypot\scripts\backup.ps1
  ```
