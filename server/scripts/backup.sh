#!/usr/bin/env bash
set -euo pipefail

MONGO_URI="${MONGO_URI:-mongodb://127.0.0.1:27017/now9}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/now9}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

echo "[NOW9 Backup] Starting mongodump at ${TIMESTAMP}..."
mongodump --uri="${MONGO_URI}" --out="${TARGET_DIR}" --gzip

chmod -R 700 "${TARGET_DIR}"

if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  echo "[NOW9 Backup] Uploading encrypted archive to s3://${S3_BACKUP_BUCKET}/backups/${TIMESTAMP}.tar.gz"
  tar -czf "${BACKUP_DIR}/${TIMESTAMP}.tar.gz" -C "${BACKUP_DIR}" "${TIMESTAMP}"
  aws s3 cp "${BACKUP_DIR}/${TIMESTAMP}.tar.gz" "s3://${S3_BACKUP_BUCKET}/backups/${TIMESTAMP}.tar.gz" --sse AES256
  rm -f "${BACKUP_DIR}/${TIMESTAMP}.tar.gz"
fi

echo "[NOW9 Backup] Pruning local backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +

echo "[NOW9 Backup] Completed: ${TARGET_DIR}"
