#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_directory_path> [target_mongo_uri]"
  exit 1
fi

BACKUP_PATH="$1"
TARGET_URI="${2:-mongodb://127.0.0.1:27017/now9_restore_verify}"

if [ ! -d "${BACKUP_PATH}" ]; then
  echo "Error: Backup directory not found: ${BACKUP_PATH}"
  exit 1
fi

echo "[NOW9 Restore] Restoring ${BACKUP_PATH} into ${TARGET_URI}..."
mongorestore --uri="${TARGET_URI}" --gzip "${BACKUP_PATH}"
echo "[NOW9 Restore] Completed."
