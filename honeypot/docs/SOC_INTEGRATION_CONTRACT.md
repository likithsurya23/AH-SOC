# External SOC Backend Integration Contract

This document specifies the endpoints expected on the external **Node.js / Express / MongoDB SOC backend** for bidirectional integration with **AH-Server**.

## Service-to-Service Authentication Headers

All requests between `AH-Server` and the SOC backend include:
- `x-soc-api-key`: Scoped shared API key (`SOC_API_KEY`)
- `x-soc-timestamp`: Unix epoch seconds (when `SOC_SHARED_SECRET` is configured)
- `x-soc-signature`: `HMAC-SHA256(SOC_SHARED_SECRET, "{timestamp}.{METHOD}.{path}.{raw_body}")`

## Expected SOC Backend Endpoints (Outbound from AH-Server)

1. **`POST /api/servers/register`**
   - Registers the AH-Server instance (`server_id`, `app_name`, `app_version`, `environment`, `hostname`, `platform`, `capabilities`).
   - Expected response: `{ "registration_id": "<string>" }`

2. **`POST /api/servers/:serverId/heartbeat`**
   - Reports server health, `psutil` CPU/memory/disk metrics, decoy states, and `pending_sync_items`.

3. **`POST /api/servers/:serverId/sync/batch`**
   - Receives `{ "server_id": "...", "items": [{ "outbox_id", "entity_type", "entity_id", "operation", "payload", "created_at" }] }`.
   - Expected response: `{ "acked_ids": [1, 2], "duplicate_ids": [3], "failed_items": [{ "outbox_id": 4, "error": "..." }] }` (or `{ "acknowledged": true }`).

4. **`POST /api/servers/:serverId/control/:requestId/result`**
   - Receives asynchronous execution results for remote control requests.

## Inbound Endpoints on AH-Server (Called by SOC Backend)

- `POST /api/integration/soc/control` — Execute allowlisted operations (`decoy.create`, `decoy.config`, `decoy.start`, `decoy.stop`, `decoy.restart`, `decoy.delete`, `decoy.rotate_token`, `ai.config`, `ai.model.load`, `ai.model.unload`) with `request_id` idempotency and `expires_at` validation.
- `GET /api/integration/soc/status` — Connectivity, registration, heartbeat, and outbox sync metrics.
- `GET /api/decoys*`, `GET /api/sessions*`, `GET /api/events*`, `GET /api/ai/*` — Read-only telemetry & metrics.
