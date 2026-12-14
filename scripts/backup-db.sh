#!/bin/sh
set -eu
umask 077
repo=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
: "${1:?Usage: scripts/backup-db.sh BACKUP_DIRECTORY}"
mkdir -p "$1"
destination=$(CDPATH= cd -- "$1" && pwd)
timestamp=$(date -u '+%Y%m%dT%H%M%SZ')
temporary=$(mktemp "$destination/.voiceflow-backup.XXXXXX")
trap 'rm -f "$temporary"' EXIT HUP INT TERM
cd "$repo"
docker compose exec -T db pg_dump -Fc -U voiceflow voiceflow > "$temporary"
test -s "$temporary"
mv "$temporary" "$destination/voiceflow-$timestamp.dump"
