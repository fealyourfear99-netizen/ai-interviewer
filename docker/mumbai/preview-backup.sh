#!/bin/sh
# One rotating preview snapshot on the encrypted host disk. Not a production backup.
set -eu
umask 077
cd "$HOME/preview-secrets"
grep -qx 'PGDATABASE=flexhire_preview' preview-dump.env
grep -qx 'PGSSLMODE=verify-full' preview-dump.env
out=$(mktemp ./preview.dump.XXXXXX)
trap 'rm -f "$out"' EXIT
sudo -n docker run --rm --env-file preview-dump.env \
  -v "$PWD/fh-supabase-ca.crt:/run/ca.crt:ro" postgres:17-alpine \
  pg_dump --no-owner --no-acl --schema=public -Fc > "$out"
sudo -n docker run --network none --rm -i postgres:17-alpine pg_restore --list < "$out" >/dev/null
mv "$out" preview.dump
