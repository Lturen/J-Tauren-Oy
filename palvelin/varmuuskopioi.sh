#!/bin/bash
# Tietokannan ja liitteiden varmuuskopio joka yö (cron). Säilytetään 14 päivää.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
KANSIO=${KANSIO:-/var/backups/jtauren}
TIEDOSTO="$KANSIO/jtauren-$(date +%F-%H%M).dump"
mkdir -p "$KANSIO"
docker compose exec -T db pg_dump -U jtauren -Fc jtauren > "$TIEDOSTO.kesken"
mv "$TIEDOSTO.kesken" "$TIEDOSTO"
find "$KANSIO" -name 'jtauren-*.dump' -mtime +14 -delete

# Liitteet kopioidaan kovina linkkeinä: kopio ei vie lisää levytilaa, mutta säilyy, vaikka liite poistetaan
# hallinnassa. Poistetun liitteen kopiossa on enää yksi linkki, ja se siivotaan 14 päivän jälkeen.
LAHDE=${LIITTEET:-$(docker volume inspect -f '{{.Mountpoint}}' jtauren_liitteet)}
mkdir -p "$KANSIO/liitteet"
cp -al --update=none "$LAHDE/." "$KANSIO/liitteet/"
find "$KANSIO/liitteet" -type f -links 1 -ctime +14 -delete
