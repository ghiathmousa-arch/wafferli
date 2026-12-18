#!/usr/bin/env bash
# Restore an encrypted backup into an EMPTY database and print a quick check
# (TECH-PLAN: monthly restore test on an empty Neon branch).
#
#   RESTORE_DATABASE_URL=... BACKUP_PASSPHRASE=... scripts/backup/restore.sh <file.dump.gpg>
#
# Refuses to touch a database that already has tables in "public".
set -euo pipefail

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is not set}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is not set}"
file="${1:?usage: restore.sh <file.dump.gpg>}"

existing="$(psql "$RESTORE_DATABASE_URL" -tAc \
  "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")"
if [ "$existing" != "0" ]; then
  echo "Refusing to restore: the target already has $existing tables in public." >&2
  echo "Use a new, empty Neon branch (or database)." >&2
  exit 1
fi

gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-fd 3 "$file" \
  3<<<"$BACKUP_PASSPHRASE" \
  | pg_restore --no-owner --no-privileges --exit-on-error --dbname "$RESTORE_DATABASE_URL"

psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -P pager=off -c "
  SELECT
    (SELECT count(*) FROM public.\"User\")  AS users,
    (SELECT count(*) FROM public.\"Brand\") AS stores,
    (SELECT count(*) FROM public.\"Offer\") AS offers,
    (SELECT count(*) FROM public.\"Order\") AS orders,
    (SELECT max(migration_name) FROM public._prisma_migrations
      WHERE finished_at IS NOT NULL)        AS last_migration;"
