import { useEffect } from 'react'
import { Link } from 'react-router-dom'

// Yhteinen seloste yksityis- ja yritysasiakkaille. Päivitä teksti ja päiväys, jos tietojen käsittely muuttuu.
export default function Tietosuoja() {
  useEffect(() => {
    const otsikko = document.title
    document.title = 'Tietosuojaseloste – J Taurén Oy'
    window.scrollTo(0, 0)
    return () => { document.title = otsikko }
  }, [])

  return (
    <main className="tietosuoja">
      <p><Link to="/">← J Taurén Oy</Link></p>
      <h1>Tietosuojaseloste</h1>
      <p className="paivitetty">Päivitetty 15.12.2026</p>
      <p>Tässä kerromme, mitä henkilötietoja J Taurén Oy kerää asiakkailtaan ja sivuston kävijöiltä, mihin niitä käytetään ja mitä oikeuksia sinulla on.</p>

      <h2>Rekisterinpitäjä</h2>
      <p>
        J Taurén Oy (Y-tunnus 3469119-6)<br />
        Santaradantie 7 A 129, 01380 Vantaa<br />
        Puhelin: <a href="tel:+358401400847">040 140 0847</a><br />
        Sähköposti: <a href="mailto:janne@jtauren.com">janne@jtauren.com</a>
      </p>
      <p>Voit ottaa meihin yhteyttä kaikissa tietosuojaan liittyvissä asioissa.</p>

      <h2>Mitä tietoja keräämme ja miksi</h2>

      <h3>Yhteydenotot</h3>
      <p>Yhteydenottolomakkeella keräämme nimesi, sähköpostiosoitteesi ja viestisi sekä puhelinnumeron, palvelun, ajoneuvon ja rekisterinumeron, jos annat ne. Käytämme tietoja vastaamiseen, tarjouksen tekemiseen ja huoltoajan sopimiseen.</p>
      <p><strong>Peruste:</strong> suostumuksesi, jonka annat lomakkeella. Ilman pakollisia tietoja emme voi vastata lomakkeen kautta, mutta voit aina soittaa.</p>

      <h3>Huoltoajat ja asiakassuhde</h3>
      <p>Kun sovit huollosta, kirjaamme kalenteriimme nimesi, puhelinnumerosi, ajoneuvon, rekisterinumeron, huoltoajan, tehtävän työn ja työhön liittyvät lisätiedot. Tiedot saamme sinulta.</p>
      <p><strong>Peruste:</strong> sopimus, eli tarvitsemme tiedot työn tekemiseen. Laskutustietoja säilytämme, koska kirjanpitolaki velvoittaa siihen.</p>

      <h3>Sivuston käyttö</h3>
      <p>Sivuston palveluntarjoaja tallentaa kävijöiden IP-osoitteita tietoturvasyistä. Emme käytä kävijäseurantaa emmekä mainosevästeitä.</p>
      <p><strong>Peruste:</strong> oikeutettu etumme pitää sivusto turvallisena ja toiminnassa.</p>

      <h3>Henkilökunnan tunnukset</h3>
      <p>Hallinnan käyttäjistä tallennamme nimen, sähköpostiosoitteen, salasanan tiivisteen ja kirjautumistiedot. <strong>Peruste:</strong> oikeutettu etumme suojata asiakastiedot.</p>

      <h2>Kuka tietoja käsittelee</h2>
      <p>Tietoja käsittelevät vain ne henkilöt, jotka tarvitsevat niitä työssään. Emme myy tietoja emmekä luovuta niitä markkinointiin. Käytämme seuraavia palveluntarjoajia:</p>
      <ul>
        <li><strong>Formspree</strong> (Yhdysvallat) välittää yhteydenottolomakkeen viestit meille.</li>
        <li><strong>Zoner</strong> (Suomi) tarjoaa sähköpostimme.</li>
        <li><strong>Hetzner</strong> (Saksa) tarjoaa palvelimen, jolla huoltokalenteri on. Palvelin sijaitsee Suomessa.</li>
        <li><strong>GitHub</strong> (Yhdysvallat) julkaisee tämän verkkosivuston.</li>
        <li><strong>Google Maps</strong> (Google) näyttää kartan yhteystietosivulla. Kun avaat sivun, Google saa IP-osoitteesi ja voi asettaa evästeitä omien ehtojensa mukaisesti.</li>
        <li><strong>Resend</strong> (Yhdysvallat) lähettää henkilökunnan kirjautumiskoodit. Asiakkaiden tietoja sinne ei lähetetä.</li>
      </ul>
      <p>Voimme luovuttaa tietoja viranomaisille, jos laki velvoittaa siihen.</p>

      <h2>Tietojen siirto EU:n ulkopuolelle</h2>
      <p>Yhdysvaltalaiset palveluntarjoajat voivat käsitellä tietoja EU- ja ETA-alueen ulkopuolella. Jos et halua, että viestisi kulkee Formspreen kautta, soita tai lähetä sähköpostia suoraan meille. Kerromme pyynnöstä lisää siirroista ja niissä käytetyistä suojatoimista.</p>

      <h2>Kuinka kauan säilytämme tietoja</h2>
      <ul>
        <li><strong>Yhteydenotot:</strong> enintään 2 vuotta viimeisestä yhteydenotosta.</li>
        <li><strong>Huoltokalenterin tiedot:</strong> enintään 3 vuotta huollosta, jotta voimme selvittää työhön liittyvät kysymykset ja reklamaatiot.</li>
        <li><strong>Laskut ja muu kirjanpitoaineisto:</strong> kirjanpitolain vaatiman ajan.</li>
        <li><strong>Varmuuskopiot:</strong> poistetut tiedot poistuvat myös varmuuskopioista noin kahdessa viikossa.</li>
      </ul>

      <h2>Miten suojaamme tietoja</h2>
      <p>Yhteydet ovat salattuja. Huoltokalenteriin pääsee vain henkilökohtaisella tunnuksella ja sähköpostiin lähetettävällä kertakäyttöisellä koodilla. Tiedot varmuuskopioidaan säännöllisesti.</p>

      <h2>Evästeet</h2>
      <p>Emme aseta evästeitä sivuston tavallisille kävijöille. Hallintaan kirjautuva henkilökunta saa yhden välttämättömän evästeen, joka pitää kirjautumisen voimassa. Google voi asettaa omia evästeitään yhteystietosivun kartassa.</p>

      <h2>Oikeutesi</h2>
      <p>Sinulla on oikeus</p>
      <ul>
        <li>saada tietää, mitä tietoja meillä on sinusta, ja saada niistä kopio</li>
        <li>pyytää virheellisten tietojen korjaamista</li>
        <li>pyytää tietojesi poistamista tai käsittelyn rajoittamista</li>
        <li>vastustaa oikeutettuun etuun perustuvaa käsittelyä</li>
        <li>saada antamasi tiedot siirrettävässä muodossa, kun käsittely perustuu suostumukseen tai sopimukseen</li>
        <li>perua suostumuksesi milloin tahansa. Peruminen ei vaikuta sitä ennen tehtyyn käsittelyyn.</li>
      </ul>
      <p>Lähetä pyyntö osoitteeseen <a href="mailto:janne@jtauren.com">janne@jtauren.com</a> tai soita. Vastaamme viimeistään kuukauden kuluessa. Voimme pyytää sinua varmistamaan henkilöllisyytesi. Emme tee automaattisia päätöksiä tai profilointia.</p>
      <p>Jos epäilet, että käsittelemme tietojasi väärin, voit tehdä valituksen tietosuojavaltuutetulle: <a href="https://tietosuoja.fi">tietosuoja.fi</a>, puhelin 029 566 6700.</p>

      <h2>Muutokset</h2>
      <p>Päivitämme selostetta, jos tietojen käsittely muuttuu. Ajantasainen versio on aina tällä sivulla.</p>
    </main>
  )
}
