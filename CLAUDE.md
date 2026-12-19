# J Taurén Oy – verkkosivusto

Vantaalla toimivan autokorjaamon (J Taurén Oy, Ford Transit -erikoisosaaminen) sivusto. Osoite: https://jtauren.com (GitHub Pages, `CNAME` juuressa). Repo: https://github.com/Lturen/J-Tauren-Oy. Kieli: suomi (kaikki sivustotekstit ja kommunikointi).

Yritys: Santaradantie 7 A 129, 01380 Vantaa. Puh. 040 140 0847 ja 040 488 0361 (tiepalvelu). janne@jtauren.com. Y-tunnus 3469119-6. Yhteydenottolomake lähetetään Formspreehen (`https://formspree.io/f/mgaevqqd`).

## Mitä projekti sisältää

### 1. Vanha staattinen sivusto (yritysasiakkaat) – repon juuri
Käsin kirjoitettu HTML/CSS ilman build-vaihetta. Sinisellä teemalla.
- Sivut: `index.html`, `ajoneuvohuolto.html`, `veneidenhuolto.html`, `tiepalvelu.html`, `yhteystiedot.html`, `aukioloajat.html` (+ `palvelut.html`, `compare-vans.html`)
- Tyylit: `style.css`; kuvat juuressa ja kansioissa `palvelut/`, `tiepalvelu/`, `Veneiden huolto kuvia/`
- Sisäiset linkit ovat suhteellisia ilman `.html`-päätettä (esim. `href="ajoneuvohuolto"`), osa juurilinkkejä (`href="/"`, `src="/palvelut/..."`).
- Julkaistaan polussa `/yritys/`. Tiepalvelusivun kuvaviittaukset korjattu ja tietosuojalinkit lisätty 15.12.2026.

### 2. React-versio (yksityisasiakkaat) – `react-app/`
Vite + React + React Router. Punainen teema.
- `/` – asiakastyypin valinta (`src/pages/Valinta.jsx`): Yksityisasiakas → `/yksityinen`, Yritysasiakas → vanha sivusto (`YRITYS_URL` tiedostossa `src/data.js`: kehityksessä `/index.html`, tuotannossa `/yritys/`).
- `/yksityinen/...` – etusivu, ajoneuvohuolto, veneidenhuolto, tiepalvelu, yhteystiedot (toimiva lomake), aukioloajat. Yhteinen runko `src/components/Layout.jsx`, apukomponentit `src/components/Parts.jsx`, palvelulistat `src/data.js`.
- Punainen teema: luokka `.theme-red` Layoutin ympärillä, värit CSS-muuttujina tiedostossa `src/react.css`. `src/style.css` on kopio vanhasta `style.css`:stä (muokkaa tarvittaessa erikseen).
- Kuvat: `react-app/public/img/` (kopioita; isot alkuperäiset pakattu: `asentaja-vantaa.jpg`, `hitsaustyot-vantaa.jpg`).
- `/hallinta` (kirjautuminen ja kalenteri) ja `/tietosuoja` (seloste, yhteinen molemmille asiakastyypeille). Linkit niihin ovat alatunnisteissa (valintasivu ja yksityispuoli; yrityspuolella vain tietosuoja). Hallinta-linkki näkyy vain, kun `API_URL` on asetettu.
- Etusivun osiot vaihtelevat taustaa ja kuvan puolta: savukonetesti (`savukonetesti.jpg`, auton VIN ja laitteen sarjanumero peitetty; älä julkaise alkuperäistä `Savukonetesti.jpeg`-kuvaa) → hitsaustyöt (mainostaa hitsausosaamista) → venehuolto → tiepalvelu → CTA.
- Vanhat osoitteet ohjataan (`App.jsx`): `/index.html` → `/`; `/ajoneuvohuolto`, `/veneidenhuolto`, `/tiepalvelu`, `/yhteystiedot`, `/aukioloajat` → `/yritys/...`; tuntemattomat → `/`. Syy: käyntikortin QR-koodi osoittaa `index.html`:ään.
- Kehityksessä `vite.config.js`:n `legacySite`-plugin tarjoilee vanhan sivuston juuresta, jotta Yritysasiakas-linkki toimii.

Ajo: ks. Paikallinen kehitys (http://localhost:5173). (VS Code Live Server näyttää vain vanhan sivuston.) Build: `npm run build`.

### 3. API – `api/`
Express 5 + Prisma 7 + PostgreSQL, TypeScript ajetaan suoraan Node 24:llä ilman build-vaihetta (importit `.ts`-päätteellä). Ohjeet: `api/README.md`.
- `src/hallinta.ts`: rajapinta `/api/hallinta` (kirjautuminen, kalenteri, käyttäjät). `src/auth.ts`: Argon2id-salasanat, istunnot, kertakoodit. `src/mail.ts`: Resend, vaihtoehtona SMTP.
- Kirjautuminen kaikille: salasana + 6-numeroinen koodi sähköpostiin (10 min, 5 yritystä). Istunto 7 pv evästeessä, joka toimii vain osoitteessa `api.jtauren.com`.
- Roolit: SUPERADMIN (2 kpl, luodaan palvelimella komennolla `luo:superadmin`) lisää admineja; ADMIN käyttää vain kalenteria.
- Kalenteri (`react-app/src/hallinta/`, TSX, FullCalendar 6): huoltoajat, muistiinpanot, raahaus, varoitus päällekkäisyydestä.
- Keikka ilman kellonaikaa: `Huoltoaika.kokoPaiva`, yksi tai useampi päivä. `loppu` on viimeistä päivää seuraava keskiyö (Suomen aikaa). Ei päällekkäisyysvaroitusta. Asiakkaan nimi on aina pakollinen. Kellonajallista varausta ei voi raahata koko päivän riville, mutta keikan voi raahata tunneille.
- Autorekisteri (välilehti Autot, `api/src/autot.ts`, `Autot.tsx`, `AutoValinta.tsx`): pääavain on rekisterinumero, joka tallennetaan aina muodossa ABC-123, ja lisäksi yksi vapaa tekstikenttä. Varaukseen valitaan auto haettavasta listasta (ei pakollinen). Kaikki adminit lisäävät ja muokkaavat, vain superadmin poistaa. Autoa, jolla on huoltoaikoja, ei voi poistaa.
- Liitteet autolle: JPG/PNG/WebP/PDF, enintään 10 Mt. Tiedostot ovat kansiossa `LIITE_KANSIO` (palvelimella taltio `jtauren_liitteet`, paikallisesti `api/liitteet`, ei gitissä) ja näkyvät vain kirjautuneille. Selain pienentää kuvat. Poistaa voi lisääjä tai superadmin.
- Reaaliaikaisuus (`api/src/tapahtumat.ts`, `react-app/src/hallinta/tapahtumat.ts`, `aani.ts`, `Ilmoitukset.tsx`): Server-Sent Events, `GET /api/hallinta/tapahtumat`. Jokainen onnistunut muutos päivittää muiden avoimet näkymät. Vain uusi huoltoaika näyttää ilmoituksen ja kilahtaa, ei samalla laitteella. Viestissä ei ole asiakastietoja. Yhteydet ovat muistissa, joten API:a ajetaan yhtenä prosessina. Kellopainike mykistää laitekohtaisesti.
- Hallinnan ulkoasu: tumma ja vaalea teema (`data-teema`, CSS-muuttujat `hallinta.css`:n alussa, valinta laitekohtaisesti `teema.ts`). Fontit `@fontsource`-paketeista, kuvakkeet `Ikoni.tsx`, ei ulkopuolisia palvelimia. Puhelimessa (alle 700 px) avautuu `Paivalista.tsx`, ja koko kalenterin saa painikkeesta. Kalenterin vieressä on `AutoPaneeli.tsx`. Julkisen sivuston `style.css` vaikuttaa myös hallintaan (esim. `header`-elementti).
- `POST /api/contact` (oma lomake-API) on tallessa mutta **pois käytöstä**. Lomakkeet käyttävät Formspreeta; oma API kytketään Actions-muuttujalla `CONTACT_URL`.

### 4. Palvelin – `palvelin/`
Hetzner Cloud (Helsinki, Ubuntu, 1 Gt), polku `/opt/jtauren`. Docker Compose: Caddy (HTTPS) + API + PostgreSQL. Ohjeet ja komennot: `palvelin/README.md`.
- Salaisuudet vain palvelimen tiedostossa `palvelin/.env` ja GitHubin Secrets-kohdassa. **Repo on julkinen: ei koskaan salasanoja, avaimia tai asiakastietoja gitiin.**
- Varmuuskopio joka yö `/var/backups/jtauren` (14 pv): tietokanta ja liitteet.
- `render.yaml` on vanha vaihtoehto, ei käytössä.

### 5. Julkaisu – `.github/workflows/deploy.yml`
Push `main`iin: testit → sivusto GitHub Pagesiin ja API palvelimelle. Push `developer`iin: vain testit ja build.
- React kootaan juureen, vanha sivusto polkuun `/yritys/`. **Uusi React-sivu pitää lisätä myös workflow'n `for sivu in ...` -listaan**, muuten se vastaa 404.
- Actions-muuttujat: `API_URL`, `HETZNER_HOST`, `HETZNER_KNOWN_HOSTS` (ja valinnainen `CONTACT_URL`); salaisuus `HETZNER_SSH_KEY`.
- DNS on Zonerilla: Pages, `api` → Hetzner, Resendin tietueet (`resend._domainkey`, `send`, `rsend`, `_dmarc`), Zonerin MX/SPF/DKIM.

## Paikallinen kehitys (Fedora, ei Nodea asennettuna)
- Podman-kontit: `podman start jtauren-db jtauren-api jtauren-web`. Sivusto :5173, API :3001. Kirjautumiskoodi: `podman logs --tail 20 jtauren-api`.
- Komennot konteissa: `podman exec jtauren-web npm run typecheck` / `npm run build`, `podman exec jtauren-api npm run typecheck`.
- API-testit: `podman exec -e TEST_DATABASE_URL=postgresql://jtauren:jtauren@localhost:5432/jtauren_test jtauren-api npm test` (tyhjentää testikannan).
- Gitin nimeä ja sähköpostia ei ole asetettu koneelle. Claude ei voi pushata: commitoi `developer`iin, ja käyttäjä ajaa VS Codessa `git push origin developer developer:main`.

## Käyttäjän päätökset
- Yhteydenottoja ei näytetä hallinnassa, eivätkä asiakkaat varaa aikoja itse.
- Yhteydenottolomake pysyy Formspreessä. Koodit lähtevät Resendillä, koska Zonerin webhotelli on irtisanottu.
- Autolla on vain rekisterinumero ja yksi tekstikenttä, ei erillisiä kenttiä. Hallinnassa oma logo.
- Tekstiviestimuistutuksia ei tehdä. Tietosuojaselostetta ei muuteta autorekisterin tai liitteiden takia.
- Julkaisuun (`main`) kysytään aina lupa. Ohjeet yksinkertaisesti ja vaihe kerrallaan, suomeksi.

## Tila (18.12.2026)
Autorekisteri, liitteet, ilmoitukset ja hallinnan uusi ulkoasu on pushattu `main`iin. Keikka ilman kellonaikaa on pushattu `main`iin. Etusivun värirajan korjaus (puhelin) ja savukonekuva ovat `developer`issa ja odottavat julkaisua. Muu yllä oleva on julkaistu.

### Avoinna
- Tietosuojaseloste (`react-app/src/pages/Tietosuoja.jsx`, Clauden kirjoittama): säilytysajat (yhteydenotot 2 v, kalenteri 3 v) ovat ehdotuksia eikä poisto ole automaattinen. Formspreen siirtoperuste EU:n ulkopuolelle on varmistamatta, samoin yrityksen muut palvelut (esim. laskutus) ja Hetznerin DPA.
- Ehdotettu, ei tehty: Google-kartta vasta painikkeesta, vanhojen kalenteritietojen automaattinen poisto.
- Zonerin vahvistus, että janne@jtauren.com ja DNS jatkuvat webhotellin päätyttyä.
- Varmuuskopion kokeilu palvelimella ja Hetznerin Backups: ei vahvistettu.
- Siivottavaa: `react-app/src/App.css`, `src/index.css`, `src/assets/`, `public/icons.svg`; iso `Tiepalvelukuva.png` (8,5 Mt) kannattaisi pakata; juuren isot alkuperäiskuvat eivät ole gitissä.
- Yritysasiakkaan puolta ei ole uusittu Reactilla.
