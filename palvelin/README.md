# Palvelin (Hetzner Cloud)

Docker Compose ajaa kolme konttia: Caddy (HTTPS), API ja PostgreSQL. Sivusto itse on GitHub Pagesissa.

## Ennen asennusta
1. Hetzner: palvelin Helsinkiin, Ubuntu LTS, vähintään 4 Gt muistia, oma SSH-avain, Backups päälle.
2. Hetznerin palomuuri: sisään vain TCP 22, 80 ja 443.
3. Zoner, DNS: A-tietue `api` -> palvelimen IP. Muihin tietueisiin ei kosketa.
4. Zoner, sähköposti: oma postilaatikko kirjautumiskoodeille sekä SMTP-palvelimen nimi ja portti (587).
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
Yökopio on samalla palvelimella, joten Hetznerin Backups tarvitaan sen lisäksi.
Ubuntun tietoturvapäivitykset asentuvat itsestään, ja palvelin käynnistyy tarvittaessa uudelleen klo 4.
