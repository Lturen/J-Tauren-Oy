# J Taurén Oy – API (yhteydenottolomake ja hallinta)

Express + Prisma + PostgreSQL. Ottaa lomakkeen vastaan, tallentaa sen tietokantaan ja lähettää sähköpostiin.

## Arkkitehtuuri (ei omaa palvelinta)

```
Selain ── sivusto: GitHub Pages (React + vanha HTML)
   │
   └─ POST /api/contact ──> API: Render (Node/Express, Frankfurt)
                               ├──> tietokanta: Neon (PostgreSQL, valitse EU-alue)
                               └──> sähköposti: Resend ──> janne@jtauren.com
```

| Osa | Palvelu | Ilmaisen tason rajat (tarkistettu 12/2026, varmista ennen käyttöä) |
|---|---|---|
| Sivusto | GitHub Pages | nykyinen ratkaisu |
| API | Render, free web service | nukahtaa 15 min hiljaisuuden jälkeen, herääminen n. 1 min; SMTP-portit estetty |
| Tietokanta | Neon, Free | 1 GB / projekti, 100 CU-tuntia / kk, nukahtaa 5 min jälkeen |
| Sähköposti | Resend, Free | 100 viestiä / pv, 3000 / kk |

Renderin oma ilmainen PostgreSQL vanhenee 30 päivässä, siksi tietokanta on Neonissa.
Jos herääminen häiritsee, Renderin maksullinen instanssi pysyy aina päällä.
Sivu herättää API:n jo yhteystiedot-sivun avautuessa (vain React-puoli).

## Paikallinen kehitys

Vaatii Docker Desktopin (tai muun PostgreSQL:n).

```
cd api
cp .env.example .env
docker compose up -d
npm install
npm run db:generate
npm run db:migrate
npm run dev            # http://localhost:3001
```

Ilman `RESEND_API_KEY`:tä viestit tulostuvat konsoliin eikä niitä lähetetä.

Toisessa terminaalissa: `cd react-app`, kopioi `.env.example` -> `.env.local`, `npm run dev`.

Testit: `npm test`. Tyypit: `npm run typecheck`. Tietojen selaus: `npm run db:studio`.

## Julkaisu pilveen

Tee järjestyksessä.

1. **Neon** (https://neon.com): luo projekti EU-alueelle (esim. Frankfurt). Kopioi kaksi yhteysosoitetta:
   pooled -> `DATABASE_URL`, suora (ei-pooled) -> `DIRECT_URL`.
2. **Resend** (https://resend.com): lisää domain `jtauren.com` ja kopioi annetut DNS-tietueet (SPF, DKIM)
   domainin DNS-hallintaan. Älä poista nykyisiä MX-tietueita, ettei janne@jtauren.com lakkaa toimimasta.
   Kun domain on vahvistettu, luo API-avain.
3. **Render** (https://render.com): New -> Blueprint -> valitse tämä GitHub-repo (`render.yaml`) ja haara.
   Syötä `DATABASE_URL`, `DIRECT_URL`, `RESEND_API_KEY`. Taulut luodaan buildissa automaattisesti.
4. Tarkista, että `https://<palvelu>.onrender.com/health` vastaa `{"ok":true}`.
5. **GitHub**: Settings -> Secrets and variables -> Actions -> Variables -> uusi muuttuja
   `API_URL` = Renderin osoite (ilman loppukauttaviivaa). Seuraava julkaisu kytkee hallinnan päälle.
   Yhteydenottolomakkeet käyttävät Formspreeta. Ne siirtyvät tähän API:in vain, jos lisäät myös muuttujan
   `CONTACT_URL` = `https://api.jtauren.com/api/contact`.
6. Vain jos `CONTACT_URL` on käytössä: lähetä testiviesti julkaistulta sivulta ja tarkista sähköposti sekä Neonin taulu `Yhteydenotto`.
   Tarkista, että sarakkeessa `ipOsoite` on oma julkinen IP-osoitteesi. Jos siinä on jokin muu
   (välityspalvelimen) osoite, säädä Renderiin ympäristömuuttuja `TRUST_PROXY` (oletus 1).
   Sama asetus vaikuttaa lähetysmäärän rajoitukseen.

## Hallinta (kirjautuminen ja kalenteri)

Osoite: `jtauren.com/hallinta`. Superadmin käyttää kalenteria ja lisää admineja. Admin käyttää vain kalenteria.

**Pakollinen: API:n osoitteena täytyy olla `https://api.jtauren.com`** (Render -> Custom Domains + CNAME-tietue),
ja sama osoite GitHubin muuttujaan `API_URL`. `onrender.com`-osoitteessa kirjautumiseväste ei toimi.

Superadminien luonti julkaistuun kantaan: aja omalta koneelta niin, että `DATABASE_URL` on Neonin osoite:

```
npm run luo:superadmin -- "Etunimi Sukunimi" osoite@example.com
```

Kirjautuminen on kaksivaiheinen: salasanan jälkeen käyttäjän sähköpostiin lähetetään 6-numeroinen koodi (Resend),
joten osoitteen on oltava oikea ja toimiva. Paikallisesti koodi tulostuu API:n konsoliin (`podman logs jtauren-api`).

Komento tulostaa salasanan kerran. Vaihda se kirjautumisen jälkeen kohdassa Salasana.

Testit vaativat PostgreSQL-testikannan (nimen loputtava `_test`, sisältö tyhjennetään): `TEST_DATABASE_URL=... npm test`.
Ilman muuttujaa hallinnan testit ohitetaan.

## Rajapinta

`POST /api/contact` (JSON, urlencoded tai multipart)

Pakolliset: `nimi`, `email`, `viesti`, `gdpr`. Valinnaiset: `puhelin`, `palvelu`, `ajoneuvo`,
`rekisterinumero`, `asiakastyyppi` (`yksityinen` | `yritys`).

| Vastaus | Merkitys |
|---|---|
| 201 | viesti lähetetty |
| 400 | virheelliset kentät |
| 403 | vieras lähdeosoite |
| 429 | yli 5 lähetystä / 15 min samasta IP:stä |
| 502 | sähköpostin lähetys epäonnistui (tiedot jäävät kantaan tilalla `EPAONNISTUI`) |

## Tietosuoja

Kantaan tallentuu henkilötietoja (yhteydenotot ja kalenterin huoltoajat), myös lähettäjän IP-osoite (`ipOsoite`), joten ennen julkaisua:

- laadi tietosuojaseloste sivustolle (mitä kerätään, miksi, säilytysaika, käsittelijät: Render, Neon, Resend)
- hyväksy palveluiden tietojenkäsittelysopimukset (DPA)
- poista vanhat tiedot säännöllisesti: `npm run db:cleanup` (oletus 24 kk, `RETENTION_MONTHS`).
  Komentoa ei ajeta automaattisesti.
