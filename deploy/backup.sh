#!/usr/bin/env bash
# Runs in the backup container: a copy now and then every 24 hours. Copies
# older than 30 days are deleted, as docs/privacy.md promises.
# "backup.sh once" makes a single copy.
set -euo pipefail
umask 077

backup() {
  local file="/backups/welead-$(date -u +%Y%m%d-%H%M%S).dump"
  # A half-written copy never gets the final name.
  pg_dump --format=custom --file="$file.part" && mv "$file.part" "$file" && echo "Backup: $(basename "$file")"
}

if [[ "${1:-}" == once ]]; then
  backup
  exit
fi

while true; do
  backup || echo "Backup FAILED." >&2
  find /backups -name 'welead-*' -mtime +29 -delete
  sleep 24h &
  wait $!
done
