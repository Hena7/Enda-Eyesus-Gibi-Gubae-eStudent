#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script for Enda Eyesus Gibi Gubae eStudent
# Required env:
#   DIRECT_URL            - Non-pooled PostgreSQL connection string (Neon direct URL)
#   BACKUP_AGE_PUBLIC_KEY - Asymmetric age public key (age1...) so CI holds NO decryption key
# Optional env:
#   BACKUP_OUTPUT_DIR     - Destination directory (default: /tmp/estudent-backups)
#   BACKUP_S3_URI         - Private S3/R2 bucket prefix (e.g. s3://eegg-private-backups/estudent)

OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-/tmp/estudent-backups}"
ALLOW_PLAINTEXT=false
DATE_STAMP="$(date -u +%Y-%m-%d_%H%M%SZ)"
DUMP_BASENAME="estudent-${DATE_STAMP}.dump"

usage() {
  cat <<'EOF'
Usage: infrastructure/scripts/backup.sh [--output-dir <dir>] [--allow-local-plaintext] [--help]

Creates a compressed PostgreSQL custom dump via DIRECT_URL, encrypts it
asymmetrically with age using BACKUP_AGE_PUBLIC_KEY, writes a SHA-256 checksum
manifest, and optionally uploads both encrypted + checksum files to BACKUP_S3_URI.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --output-dir)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --allow-local-plaintext)
      ALLOW_PLAINTEXT=true
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ -z "${DIRECT_URL:-}" ]]; then
  echo "ERROR: DIRECT_URL must be set to the non-pooled PostgreSQL URL." >&2
  exit 1
fi

if [[ "$DIRECT_URL" == *"-pooler."* ]]; then
  echo "ERROR: Refusing backup from pooled connection string. Set DIRECT_URL to the direct connection." >&2
  exit 1
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "ERROR: pg_dump is required but not installed in PATH." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"
RAW_DUMP="${OUTPUT_DIR}/${DUMP_BASENAME}"
FINAL_FILE="${RAW_DUMP}"

cleanup() {
  if [[ "$ALLOW_PLAINTEXT" != true && -f "$RAW_DUMP" && "$FINAL_FILE" != "$RAW_DUMP" ]]; then
    rm -f "$RAW_DUMP"
  fi
}
trap cleanup EXIT

echo "[backup] Dumping database to temporary custom-format archive..."
pg_dump --format=custom --no-owner --no-privileges "$DIRECT_URL" --file="$RAW_DUMP"

if [[ -n "${BACKUP_AGE_PUBLIC_KEY:-}" ]]; then
  if ! command -v age >/dev/null 2>&1; then
    echo "ERROR: age encryption tool is required when BACKUP_AGE_PUBLIC_KEY is set." >&2
    exit 1
  fi
  FINAL_FILE="${RAW_DUMP}.age"
  age -r "$BACKUP_AGE_PUBLIC_KEY" -o "$FINAL_FILE" "$RAW_DUMP"
  rm -f "$RAW_DUMP"
  echo "[backup] Encrypted archive created at: ${FINAL_FILE}"
elif [[ "$ALLOW_PLAINTEXT" == true ]]; then
  echo "[backup] WARNING: Creating unencrypted local test archive at: ${FINAL_FILE}"
else
  echo "ERROR: BACKUP_AGE_PUBLIC_KEY must be set (refusing unencrypted backup without --allow-local-plaintext)." >&2
  exit 1
fi

sha256sum "$FINAL_FILE" > "${FINAL_FILE}.sha256"
echo "[backup] Checksum written: ${FINAL_FILE}.sha256"

if [[ -n "${BACKUP_S3_URI:-}" ]]; then
  if ! command -v aws >/dev/null 2>&1; then
    echo "ERROR: aws CLI is required when BACKUP_S3_URI is configured." >&2
    exit 1
  fi
  aws s3 cp "$FINAL_FILE" "${BACKUP_S3_URI%/}/$(basename "$FINAL_FILE")"
  aws s3 cp "${FINAL_FILE}.sha256" "${BACKUP_S3_URI%/}/$(basename "${FINAL_FILE}.sha256")"
  echo "[backup] Uploaded encrypted backup + checksum to ${BACKUP_S3_URI}"
fi

echo "[backup] Backup complete: $(basename "$FINAL_FILE")"
