# Adaptive AI Honeypot and Deception Network

An M.Tech cybersecurity research and operations platform combining isolated SSH, HTTP, and Database (MySQL-compatible) decoys, an optional Hugging Face LLM responder with state validation and rule-based fallback, deterministic IOC extraction, a Node.js/Express + MongoDB + Socket.IO backend, and an administrator-only React Native (Expo) mobile Security Operations Center.

---

## Architecture Overview

- **`backend/`** — Node.js + Express REST API, Socket.IO real-time publisher, Mongoose schemas across 10 collections (`users`, `authSessions`, `decoys`, `sessions`, `events`, `responderConfigs`, `indicators`, `evaluationRuns`, `notifications`, `auditLogs`), Helmet/CORS/rate-limiting, JWT + `AuthSession` revocation, and append-only audit logs.
- **`honeypot/ssh/`** — Isolated AsyncSSH decoy with synthetic filesystem (`SyntheticFilesystem`), `RuleBasedResponder`, optional local Hugging Face `HuggingFaceLLMEngine`, `StateValidator`, `SafetyValidator`, and internal ingestion client.
- **`honeypot/http/`** — Isolated `aiohttp` HTTP decoy capturing requests, sanitized headers, bounded body snippets, and synthetic responses.
- **`honeypot/database/`** — Isolated MySQL-compatible protocol simulator (`mysql_protocol.py`, `synthetic_db.py`) without executing queries on real databases.
- **`honeypot/cowrie/`** — Isolated `cowrie/cowrie:2.6.0` baseline Docker Compose deployment (`2223:2222`).
- **`evaluation/`** — Repeatable SSH benchmark runner (`runner.py`, `scenarios/ssh_eval_v1.json`) comparing `rule_based`, `llm_no_validation`, `llm_with_validation`, and `cowrie_baseline` with isolated `sourceKind: "evaluation"` persistence.
- **`mobile/`** — React Native + Expo Router + NativeWind + Victory Native / Skia administrator mobile application.
- **`deploy/`** — NGINX TLS reverse proxy template (`deploy/nginx/adaptive-honeypot.conf`) and MongoDB backup/recovery guide (`deploy/BACKUP_AND_RECOVERY.md`).

---

## Prerequisites

- **Node.js** >= 20 LTS and npm
- **Python** >= 3.11 (verified with 3.14 venv at `honeypot/ssh/.venv`)
- **MongoDB** (Atlas or local replica set) and optional **Redis** 7+
- **Docker & Docker Compose** (required for containerized honeypots and Cowrie baseline)
- **Android Studio / Expo CLI** (for Android emulator or EAS builds)

---

## Installation & Configuration

### 1. Environment Files

Copy the `.env.example` templates and set secure secrets before starting services:

- `backend/.env.example` → `backend/.env` (`MONGO_URI`, `JWT_SECRET`, `INTERNAL_INGESTION_SECRET`, `DECOY_HEARTBEAT_SECRET`, `CORS_ORIGINS`)
- `honeypot/ssh/.env.example` → `honeypot/ssh/.env` (`INTERNAL_INGESTION_SECRET`, `BACKEND_API_URL`, `SSH_DECOY_ID`, `RESPONDER_MODE`)
- `honeypot/http/.env.example` → `honeypot/http/.env`
- `honeypot/database/.env.example` → `honeypot/database/.env`
- `mobile/.env.example` → `mobile/.env` (`EXPO_PUBLIC_API_URL`)

> Never commit `.env` files or database credentials to Git.

### 2. Backend Setup

```bash
cd backend
npm install
npm run provision:admin
npm run dev
```

### 3. Python Honeypots & Evaluation Runner Setup

```bash
cd honeypot/ssh
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Install `honeypot/http/requirements.txt` and `honeypot/database/requirements.txt` in their respective environments (or run via Docker).

### 4. Mobile Application Setup

```bash
cd mobile
npm install
npx expo start
```

For Android native builds, see `mobile/eas.json` (`development`, `preview` APK, `production` AAB) or run `npx expo run:android`.

---

## Running & Deployment (Docker Compose)

A unified [docker-compose.yml](file:///d:/Projects/Adaptive-Honeypot/docker-compose.yml) is provided at the repository root with healthchecks, `depends_on` readiness, `restart: unless-stopped`, dropped Linux capabilities (`cap_drop: [ALL]`), `no-new-privileges:true`, read-only root filesystems for decoys, and resource limits:

```bash
# Start Redis, Backend, and SSH/HTTP/Database honeypots
docker compose up -d --build

# Include HTTPS NGINX reverse proxy (requires ./deploy/certs/fullchain.pem & privkey.pem)
docker compose --profile proxy up -d
```

See [deploy/BACKUP_AND_RECOVERY.md](file:///d:/Projects/Adaptive-Honeypot/deploy/BACKUP_AND_RECOVERY.md) for `mongodump` / `mongorestore` backup and recovery procedures.

---

## Testing & Verification

- **Backend syntax checks:** `node --check src/server.js` (and module files)
- **Python compilation & simulator checks:** `python -m py_compile` on `honeypot/ssh/*.py`, `honeypot/http/*.py`, `honeypot/database/*.py`, `evaluation/runner.py`
- **Mobile TypeScript check:** `cd mobile && npx tsc --noEmit`
- **Research Evaluation Benchmark:**
  ```bash
  python evaluation/runner.py --targets rule_based --skip-unavailable
  ```
