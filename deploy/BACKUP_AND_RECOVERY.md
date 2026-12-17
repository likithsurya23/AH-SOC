# MongoDB Backup & Recovery Procedures

The Adaptive AI Honeypot persists all operational, security evidence, audit, and research data across 10 MongoDB collections (`users`, `authSessions`, `decoys`, `sessions`, `events`, `responderConfigs`, `indicators`, `evaluationRuns`, `notifications`, `auditLogs`).

> **Important:** `auditLogs` is append-only at the application layer, and security evidence (`sessions`, `events`, `indicators`, `evaluationRuns`) does not auto-expire. Perform backups regularly before schema changes or upgrades.

## 1. Automated Logical Backup (`mongodump`)

Set `MONGO_URI` in your environment (never hardcode credentials in scripts or Git) and run:

```bash
# Compressed archive backup with timestamp
mongodump --uri="$MONGO_URI" --archive="./backups/adaptive-honeypot-$(date -u +%Y%m%dT%H%M%SZ).archive.gz" --gzip
```

### Windows PowerShell

```powershell
$ts = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
New-Item -ItemType Directory -Force -Path ".\backups" | Out-Null
mongodump --uri="$env:MONGO_URI" --archive=".\backups\adaptive-honeypot-$ts.archive.gz" --gzip
```

## 2. Verification of Backup Archive

Verify archive integrity without modifying the live database:

```bash
mongorestore --dryRun --gzip --archive="./backups/adaptive-honeypot-<TIMESTAMP>.archive.gz" --uri="$MONGO_URI"
```

## 3. Recovery (`mongorestore`)

To restore into a clean target database or recover from corruption:

```bash
mongorestore --gzip --archive="./backups/adaptive-honeypot-<TIMESTAMP>.archive.gz" --uri="$MONGO_URI" --nsInclude="adaptive-honeypot.*"
```

If replacing an existing corrupted collection set, pass `--drop` only after confirming the backup archive is valid and taking a pre-restore snapshot.

## 4. Retention & Security Guidelines

- Encrypt backup archives at rest (e.g., KMS/SSE or GPG) because `users` contains password hashes and `events` contains captured attacker payloads.
- Restrict backup access to authorized infrastructure administrators only.
- Retain daily backups for 30 days and research evaluation archives for the project lifecycle.
