#!/usr/bin/env bash
set -euo pipefail

BACKUP_ROOT="${1:-./honeypot/storage/backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

if [ -f "./honeypot/storage/data/ah_server.db" ]; then
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "./honeypot/storage/data/ah_server.db" ".backup '${TARGET_DIR}/ah_server.db'"
  else
    cp "./honeypot/storage/data/ah_server.db" "${TARGET_DIR}/ah_server.db"
  fi
fi

if [ -d "./honeypot/storage/results" ]; then
  cp -r "./honeypot/storage/results" "${TARGET_DIR}/results"
fi

echo "Backup created at ${TARGET_DIR}"
