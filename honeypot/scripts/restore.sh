#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:?Usage: restore.sh <backup_dir>}"

if [ -f "${BACKUP_DIR}/ah_server.db" ]; then
  mkdir -p "./honeypot/storage/data"
  cp "${BACKUP_DIR}/ah_server.db" "./honeypot/storage/data/ah_server.db"
  echo "Restored ah_server.db"
fi

if [ -d "${BACKUP_DIR}/results" ]; then
  mkdir -p "./honeypot/storage/results"
  cp -r "${BACKUP_DIR}/results/." "./honeypot/storage/results/"
  echo "Restored honeypot/storage/results"
fi
