# Palvelin (Hetzner Cloud)

Docker Compose ajaa kolme konttia: Caddy (HTTPS), API ja PostgreSQL. Sivusto itse on GitHub Pagesissa.

## Ennen asennusta
1. Hetzner: palvelin Helsinkiin, Ubuntu LTS, vähintään 1 Gt muistia (kontit käyttävät n. 200 Mt, skripti lisää swapin), oma SSH-avain, Backups päälle.
2. Hetznerin palomuuri: sisään vain TCP 22, 80 ja 443.
3. Zoner, DNS: A-tietue `api` -> palvelimen IP. Muihin tietueisiin ei kosketa.
4. Resend: domain `jtauren.com` vahvistettu (DNS Zonerilla) ja API-avain oikeudella Sending access.
5. Koodi on GitHubin `main`-haarassa.

## Asennus
```
ssh root@PALVELIMEN_IP
curl -fsSLo asenna.sh https://raw.githubusercontent.com/Lturen/J-Tauren-Oy/main/palvelin/asenna.sh
bash asenna.sh
```
Skripti kysyy sähköpostin asetukset ja tulostaa lopuksi GitHubiin lisättävät arvot.

## Käyttöönotto
```
cd /opt/jtauren/palvelin
docker compose exec api npm run testaa:posti -- oma@osoite.fi
docker compose exec api npm run luo:superadmin -- "Etunimi Sukunimi" oma@osoite.fi
```
Tarkista `https://api.jtauren.com/health`. Lisää sitten GitHubiin muuttuja `API_URL` = `https://api.jtauren.com`
ja aja Actions -> Build and deploy -> Run workflow (`main`).

## Sähköposti myöhemmin
Asennuksessa SMTP-palvelimen voi jättää tyhjäksi. Silloin kirjautumiskoodi näkyy vain palvelimen lokissa:
`docker compose logs --tail 20 api`. Käytössä on Resend: lisää tiedostoon `.env` rivi
`RESEND_API_KEY=re_...`, aja `docker compose up -d` ja sitten `testaa:posti`. `SMTP_HOST` jätetään tyhjäksi.
(Vaihtoehto: oma postilaatikko kentillä `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS='...'` ja `LAHETTAJA`.)

## Ylläpito
| Asia | Komento kansiossa `/opt/jtauren/palvelin` |
|---|---|
| Tila | `docker compose ps` |
| Lokit | `docker compose logs --tail 100 api` |
| Päivitys käsin | `sudo -u julkaisu ./paivita.sh` |
| Varmuuskopio heti | `./varmuuskopioi.sh` (tallentuu `/var/backups/jtauren`, 14 pv) |
| Asetusten muutos | muokkaa `.env`, sitten `docker compose up -d` |

Palautus (korvaa nykyiset tiedot):
```
docker compose stop api
docker compose exec -T db pg_restore -U jtauren -d jtauren --clean --if-exists < /var/backups/jtauren/TIEDOSTO.dump
docker compose start api
```
Liitteet (autojen kuvat ja PDF:t) ovat kansiossa `/var/backups/jtauren/liitteet`. Palautus säilyttää nykyiset tiedostot:
```
cp -a --update=none /var/backups/jtauren/liitteet/. "$(docker volume inspect -f '{{.Mountpoint}}' jtauren_liitteet)/"
```
Yökopio on samalla palvelimella, joten Hetznerin Backups tarvitaan sen lisäksi.
Ubuntun tietoturvapäivitykset asentuvat itsestään, ja palvelin käynnistyy tarvittaessa uudelleen klo 4.
