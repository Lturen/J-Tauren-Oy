#!/bin/bash
# Uuden Ubuntu-palvelimen asennus. Ajetaan kerran root-käyttäjänä, voi ajaa turvallisesti uudelleen.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo 'Aja root-käyttäjänä.' >&2; exit 1; }
REPO=${REPO:-https://github.com/Lturen/J-Tauren-Oy.git}
HAARA=${HAARA:-main}
POLKU=/opt/jtauren

# Pienellä palvelimella konttien rakentaminen voi hetkellisesti viedä kaiken muistin
if [ "$(free -m | awk '/^Mem:/{print $2}')" -lt 3000 ] && [ -z "$(swapon --show --noheadings)" ]; then
  echo '== Varamuisti 2 Gt'
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo '== Paketit ja automaattiset tietoturvapäivitykset'
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq git cron openssl docker.io docker-compose-v2 docker-buildx unattended-upgrades
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades
printf 'Unattended-Upgrade::Automatic-Reboot "true";\nUnattended-Upgrade::Automatic-Reboot-Time "04:00";\n' > /etc/apt/apt.conf.d/52jtauren
systemctl enable --now docker cron

if [ -s /root/.ssh/authorized_keys ]; then
  echo '== SSH vain avaimella'
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' > /etc/ssh/sshd_config.d/00-jtauren.conf
  sshd -t && systemctl reload ssh
fi

echo '== Sovellus'
id julkaisu >/dev/null 2>&1 || useradd --create-home --shell /bin/bash julkaisu
usermod -aG docker julkaisu
install -d -o julkaisu -g julkaisu "$POLKU"
[ -d "$POLKU/.git" ] || sudo -u julkaisu git clone --branch "$HAARA" "$REPO" "$POLKU"

ASETUKSET="$POLKU/palvelin/.env"
if [ ! -f "$ASETUKSET" ]; then
  echo '== Sähköpostin asetukset (Zoner)'
  SMTP_PORT='' SMTP_USER='' SMTP_PASS=''
  read -rp 'SMTP-palvelin (tyhjä = lisätään myöhemmin): ' SMTP_HOST
  if [ -n "$SMTP_HOST" ]; then
    read -rp 'Portti [587]: ' SMTP_PORT
    read -rp 'Postilaatikon osoite: ' SMTP_USER
    read -rsp 'Postilaatikon salasana (ei näy): ' SMTP_PASS; echo
  fi
  SMTP_PASS=${SMTP_PASS//\'/\\\'}
  (
    umask 077
    printf "API_DOMAIN=%s\nPOSTGRES_PASSWORD=%s\nSMTP_HOST=%s\nSMTP_PORT=%s\nSMTP_USER=%s\nSMTP_PASS='%s'\n" \
      "${API_DOMAIN:-api.jtauren.com}" "$(openssl rand -hex 24)" "$SMTP_HOST" "${SMTP_PORT:-587}" "$SMTP_USER" "$SMTP_PASS" > "$ASETUKSET"
  )
  chown julkaisu:julkaisu "$ASETUKSET"
fi

echo '== Varmuuskopio joka yö klo 2.30'
echo "30 2 * * * root $POLKU/palvelin/varmuuskopioi.sh" > /etc/cron.d/jtauren

echo '== Käynnistys'
sudo -u julkaisu "$POLKU/palvelin/paivita.sh"

# GitHub Actionsin avain: sillä voi ajaa vain päivitysskriptin
AVAIMET=/home/julkaisu/.ssh/authorized_keys
if [ ! -f "$AVAIMET" ]; then
  install -d -m 700 -o julkaisu -g julkaisu /home/julkaisu/.ssh
  TMP=$(mktemp -d)
  ssh-keygen -q -t ed25519 -N '' -C github-actions -f "$TMP/avain"
  echo "command=\"$POLKU/palvelin/paivita.sh\",restrict $(cat "$TMP/avain.pub")" > "$AVAIMET"
  chown julkaisu:julkaisu "$AVAIMET"; chmod 600 "$AVAIMET"
  IP=$(hostname -I | awk '{print $1}')
  cat <<OHJE

== Lisää GitHubiin: Settings -> Secrets and variables -> Actions
Variables:
  HETZNER_HOST = $IP
  HETZNER_KNOWN_HOSTS = $IP $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)
Secrets:
  HETZNER_SSH_KEY = (kaikki rivit alta; näytetään vain tämän kerran, älä lähetä kenellekään)

$(cat "$TMP/avain")
OHJE
  rm -rf "$TMP"
fi
