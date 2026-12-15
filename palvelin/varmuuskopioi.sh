#!/bin/bash
# Tietokannan varmuuskopio joka yö (cron). Säilytetään 14 päivää.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
KANSIO=${KANSIO:-/var/backups/jtauren}
TIEDOSTO="$KANSIO/jtauren-$(date +%F-%H%M).dump"
mkdir -p "$KANSIO"
docker compose exec -T db pg_dump -U jtauren -Fc jtauren > "$TIEDOSTO.kesken"
mv "$TIEDOSTO.kesken" "$TIEDOSTO"
find "$KANSIO" -name 'jtauren-*.dump' -mtime +14 -delete
