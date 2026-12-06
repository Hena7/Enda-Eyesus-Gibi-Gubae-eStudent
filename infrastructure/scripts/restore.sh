#!/usr/bin/env bash
set -euo pipefail

# Isolated PostgreSQL restore & verification drill script
# NEVER point --target-url at a production database.

BACKUP_FILE=""
CHECKSUM_FILE=""
AGE_KEY_FILE="${AGE_PRIVATE_KEY_FILE:-}"
TARGET_DB_URL="${ISOLATED_RESTORE_DATABASE_URL:-}"
ALLOW_PLAINTEXT=false

usage() {
  cat <<'EOF'
Usage: infrastructure/scripts/restore.sh --backup <file> --target-url <postgres-url> [options]

Options:
  --backup <path>         Path to .dump.age or .dump archive
  --checksum <path>       Optional .sha256 file (defaults to <backup>.sha256 if present)
  --age-key <path>        Private key file for age decryption (required for .age archives)
  --target-url <url>      Isolated PostgreSQL target database URL (must NOT be production)
  --allow-plaintext       Allow restoring an unencrypted .dump file in isolated drills
  --help                  Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup)
      BACKUP_FILE="$2"
      shift 2
      ;;
    --checksum)
      CHECKSUM_FILE="$2"
      shift 2
      ;;
    --age-key)
      AGE_KEY_FILE="$2"
      shift 2
      ;;
    --target-url)
      TARGET_DB_URL="$2"
      shift 2
      ;;
    --allow-plaintext)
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

if [[ -z "$BACKUP_FILE" || -z "$TARGET_DB_URL" ]]; then
  echo "ERROR: --backup and --target-url are required." >&2
  usage >&2
  exit 1
fi

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [[ -n "${DIRECT_URL:-}" && "$TARGET_DB_URL" == "$DIRECT_URL" ]]; then
  echo "ERROR: Refusing restore! Target URL matches production DIRECT_URL." >&2
  exit 1
fi

if [[ "$TARGET_DB_URL" == *".neon.tech"* ]]; then
  echo "ERROR: Refusing restore into *.neon.tech host. Run restore drills only against an isolated PostgreSQL instance." >&2
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1 || ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: pg_restore and psql are required in PATH." >&2
  exit 1
fi

if [[ -z "$CHECKSUM_FILE" && -f "${BACKUP_FILE}.sha256" ]]; then
  CHECKSUM_FILE="${BACKUP_FILE}.sha256"
fi

if [[ -n "$CHECKSUM_FILE" ]]; then
  echo "[restore] Verifying SHA-256 checksum..."
  (
    cd "$(dirname "$BACKUP_FILE")"
    sha256sum -c "$(basename "$CHECKSUM_FILE")"
  )
fi

WORK_DUMP="$BACKUP_FILE"
TEMP_DECRYPTED=""
cleanup() {
  if [[ -n "$TEMP_DECRYPTED" && -f "$TEMP_DECRYPTED" ]]; then
    rm -f "$TEMP_DECRYPTED"
  fi
}
trap cleanup EXIT

if [[ "$BACKUP_FILE" == *.age ]]; then
  if [[ -z "$AGE_KEY_FILE" || ! -f "$AGE_KEY_FILE" ]]; then
    echo "ERROR: --age-key pointing to an existing private key file is required for .age archives." >&2
    exit 1
  fi
  if ! command -v age >/dev/null 2>&1; then
    echo "ERROR: age decryption binary not found in PATH." >&2
    exit 1
  fi
  TEMP_DECRYPTED="$(mktemp /tmp/estudent-restore-XXXXXX.dump)"
  age -d -i "$AGE_KEY_FILE" -o "$TEMP_DECRYPTED" "$BACKUP_FILE"
  WORK_DUMP="$TEMP_DECRYPTED"
elif [[ "$ALLOW_PLAINTEXT" != true ]]; then
  echo "ERROR: Plaintext archive provided without --allow-plaintext." >&2
  exit 1
fi

echo "[restore] Restoring archive into isolated PostgreSQL database..."
pg_restore --no-owner --no-privileges --clean --if-exists --dbname="$TARGET_DB_URL" "$WORK_DUMP"

echo "[restore] Verifying restored tables & migration state..."
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -c "
  SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
  UNION ALL
  SELECT 'students', COUNT(*) FROM students
  UNION ALL
  SELECT 'courses', COUNT(*) FROM courses
  UNION ALL
  SELECT 'enrollments', COUNT(*) FROM enrollments
  UNION ALL
  SELECT 'course_results', COUNT(*) FROM course_results
  UNION ALL
  SELECT 'certificates', COUNT(*) FROM certificates
  UNION ALL
  SELECT '_prisma_migrations', COUNT(*) FROM _prisma_migrations;
"

echo "[restore] Verification drill succeeded cleanly."
