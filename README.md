# Adaptive AI Honeypot and Deception Network

An M.Tech cybersecurity research and operations platform combining isolated SSH, HTTP, and Database (MySQL-compatible) decoys, an optional Hugging Face LLM responder with state validation and rule-based fallback, deterministic IOC extraction, a Node.js/Express + MongoDB + Socket.IO backend, and an administrator-only React Native (Expo) mobile Security Operations Center.

---

## Architecture Overview

- **`backend/`** — Node.js + Express REST API, Socket.IO real-time publisher, Mongoose schemas across 10 collections (`users`, `authSessions`, `decoys`, `sessions`, `events`, `responderConfigs`, `indicators`, `evaluationRuns`, `notifications`, `auditLogs`), Helmet/CORS/rate-limiting, JWT + `AuthSession` revocation, and append-only audit logs.
- **`mobile/`** — React Native + Expo Router + NativeWind + Victory Native / Skia administrator mobile application.
- **`deploy/`** — NGINX TLS reverse proxy template (`deploy/nginx/adaptive-honeypot.conf`) and MongoDB backup/recovery guide (`deploy/BACKUP_AND_RECOVERY.md`).

- **`honeypot/`** — Honeypot subsystem:
  - `honeypot/decoys/` — Dockerized SSH, HTTP, and Database (MySQL-compatible) decoy servers, plus the isolated Cowrie baseline.
  - `honeypot/runtime/` — FastAPI runtime engine, SQLite storage, and local Hugging Face LLM responder.
  - `honeypot/evaluation/` — Research evaluation runner and scenarios (`honeypot/evaluation/scenarios/`).
  - `honeypot/storage/` — Runtime data, logs, local model weights, and evaluation results.
  - `honeypot/scripts/` & `honeypot/docs/` — Backup/restore scripts and deployment/integration documentation.

---

## Prerequisites

- **Node.js** >= 20 LTS and npm
- **MongoDB** (Atlas or local replica set) and optional **Redis** 7+
- **Docker & Docker Compose** (optional, for containerized backend, Redis, and NGINX TLS proxy)
- **Android Studio / Expo CLI** (for Android emulator or EAS builds)

---

## Installation & Configuration

### 1. Environment Files

Copy the `.env.example` templates and set secure secrets before starting services:

- `backend/.env.example` → `backend/.env` (`MONGO_URI`, `JWT_SECRET`, `INTERNAL_INGESTION_SECRET`, `DECOY_HEARTBEAT_SECRET`, `CORS_ORIGINS`)
- `mobile/.env.example` → `mobile/.env` (`EXPO_PUBLIC_API_URL`)

> Ensure `INTERNAL_INGESTION_SECRET` and `DECOY_HEARTBEAT_SECRET` match `INTERNAL_INGESTION_SECRET` configured in `Adaptive-Honeypot-Server`. Never commit `.env` files or database credentials to Git.

### 2. Backend Setup

```bash
cd backend
npm install
npm run provision:admin
npm run dev
```

### 3. Mobile Application Setup

```bash
cd mobile
npm install
npx expo start
```

For Android native builds, see `mobile/eas.json` (`development`, `preview` APK, `production` AAB) or run `npx expo run:android`.

---

## Running & Deployment (Docker Compose)

A standalone [docker-compose.yml](file:///D:/Mtech-final-project/Adaptive-Honeypot/docker-compose.yml) is provided at the repository root with healthchecks, `depends_on` readiness, `restart: unless-stopped`, dropped Linux capabilities (`cap_drop: [ALL]`), `no-new-privileges:true`, and resource limits:

```bash
# Start Redis and Backend
docker compose up -d --build

# Include HTTPS NGINX reverse proxy (requires ./deploy/certs/fullchain.pem & privkey.pem)
docker compose --profile proxy up -d
```

See [deploy/BACKUP_AND_RECOVERY.md](file:///D:/Mtech-final-project/Adaptive-Honeypot/deploy/BACKUP_AND_RECOVERY.md) for `mongodump` / `mongorestore` backup and recovery procedures.

---

## Testing & Verification

- **Backend syntax checks:** `node --check src/server.js` (and module files)
- **Mobile TypeScript check:** `cd mobile && npx tsc --noEmit`
