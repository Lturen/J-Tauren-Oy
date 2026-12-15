#!/bin/bash
# Hakee uusimman version ja käynnistää kontit. GitHub Actions ajaa tämän, kun main päivittyy.
set -euo pipefail
cd "$(dirname "$0")"

# Funktiona, jotta bash lukee koko skriptin ennen kuin git pull mahdollisesti muuttaa sitä
paivita() {
  git pull --ff-only
  docker compose up -d --build --remove-orphans
  for _ in $(seq 30); do
    if docker compose exec -T api node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
      docker image prune -f >/dev/null
      echo 'API toimii.'
      exit 0
    fi
    sleep 2
  done
  echo 'API ei käynnistynyt:' >&2
  docker compose logs --tail 40 api >&2
  exit 1
}

paivita
