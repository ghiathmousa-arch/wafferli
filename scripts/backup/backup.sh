#!/usr/bin/env bash
# Encrypted pg_dump of one database (TECH-PLAN: backups and restore).
#
#   DATABASE_URL=... BACKUP_PASSPHRASE=... scripts/backup/backup.sh <out-dir>
#
# Writes <out-dir>/wafferli-<UTC stamp>.dump.gpg (pg_dump custom format,
# GPG symmetric AES-256) and prints its path. Needs pg_dump at least as new
# as the server, and gpg.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is not set}"
out_dir="${1:?usage: backup.sh <out-dir>}"

mkdir -p "$out_dir"
stamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
file="$out_dir/wafferli-$stamp.dump.gpg"

# Passphrase on fd 3, so it never shows in the process list.
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" \
  | gpg --batch --yes --quiet --symmetric --cipher-algo AES256 \
      --pinentry-mode loopback --passphrase-fd 3 --output "$file" \
      3<<<"$BACKUP_PASSPHRASE"

# Prove the file decrypts and holds tables before calling it a backup.
tables="$(gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-fd 3 "$file" \
  3<<<"$BACKUP_PASSPHRASE" | pg_restore --list | grep -c ' TABLE ' || true)"
if [ "$tables" -lt 1 ]; then
  echo "Backup check failed: no tables in $file" >&2
  exit 1
fi

echo "Backup OK: $tables tables, $(du -h "$file" | cut -f1)" >&2
echo "$file"
