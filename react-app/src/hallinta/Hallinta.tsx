import { useEffect, useState, type FormEvent } from 'react'
import { img } from '../data.js'
import { ApiError, ISTUNTO_PAATTYI, api, virheteksti, type Kayttaja } from './api.ts'
import Autot from './Autot.tsx'
import Ikoni, { type IkoniNimi } from './Ikoni.tsx'
import Ilmoitukset from './Ilmoitukset.tsx'
import Kalenteri from './Kalenteri.tsx'
import Kayttajat from './Kayttajat.tsx'
import Oma from './Oma.tsx'
import { useTeema } from './teema.ts'
import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/500.css'
import '@fontsource/instrument-sans/600.css'
import '@fontsource/wix-madefor-display/600.css'
import '@fontsource/wix-madefor-display/700.css'
import '@fontsource/spline-sans-mono/600.css'
import './hallinta.css'

type Nakyma = 'kalenteri' | 'autot' | 'kayttajat' | 'oma'

export default function Hallinta() {
  // undefined = tarkistetaan istuntoa, null = ei kirjautunut
  const [kayttaja, setKayttaja] = useState<Kayttaja | null | undefined>(undefined)
  const [nakyma, setNakyma] = useState<Nakyma>('kalenteri')
  const [avattuAuto, setAvattuAuto] = useState<string | null>(null)
  const [virhe, setVirhe] = useState('')
  const [teema, vaihdaTeema] = useTeema()

  useEffect(() => {
    const otsikko = document.title
    document.title = 'Hallinta – J Taurén Oy'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    const paattyi = () => setKayttaja(null)
    window.addEventListener(ISTUNTO_PAATTYI, paattyi)
    api<Kayttaja>('GET', '/mina').then(setKayttaja, (err) => {
      setKayttaja(null)
      if (!(err instanceof ApiError && err.status === 401)) setVirhe(virheteksti(err))
    })
    return () => {
      document.title = otsikko
      robots.remove()
      window.removeEventListener(ISTUNTO_PAATTYI, paattyi)
    }
  }, [])

  if (kayttaja === undefined) return <div className="hallinta h-keskella" data-teema={teema}><p role="status">Avataan hallintaa… Tämä voi kestää hetken.</p></div>
  if (!kayttaja) return <Kirjautuminen teema={teema} alkuvirhe={virhe} onKirjautui={(k) => { setNakyma('kalenteri'); setKayttaja(k) }} />

  const ulos = async () => {
    try {
      await api('POST', '/ulos')
      setVirhe('')
      setKayttaja(null)
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) window.alert(`Uloskirjaus ei onnistunut. ${virheteksti(err)}`)
    }
  }

  const valilehti = (id: Nakyma, teksti: string, ikoni: IkoniNimi) => (
    <button type="button" aria-current={nakyma === id ? 'page' : undefined} onClick={() => { setAvattuAuto(null); setNakyma(id) }}><Ikoni nimi={ikoni} koko={18} />{teksti}</button>
  )

  const nimikirjaimet = kayttaja.nimi.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="hallinta" data-teema={teema}>
      <div className="h-palkki">
        <div className="h-merkki">
          <img src={img('logo.png')} alt="" />
          <div><strong>J Taurén</strong><span>Korjaamon hallinta</span></div>
        </div>
        <nav aria-label="Hallinta">
          {valilehti('kalenteri', 'Kalenteri', 'kalenteri')}
          {valilehti('autot', 'Autot', 'auto')}
          {kayttaja.rooli === 'SUPERADMIN' && valilehti('kayttajat', 'Käyttäjät', 'kayttajat')}
          {valilehti('oma', 'Salasana', 'lukko')}
        </nav>
        <div className="h-kuka">
          <span className="h-nimikirjaimet" title={kayttaja.nimi} aria-hidden="true">{nimikirjaimet}</span>
          <span className="h-nimi">{kayttaja.nimi}</span>
          <button type="button" className="h-ikoninappi" aria-label={teema === 'tumma' ? 'Vaihda vaaleaan teemaan' : 'Vaihda tummaan teemaan'} title={teema === 'tumma' ? 'Vaalea teema' : 'Tumma teema'} onClick={vaihdaTeema}>
            <Ikoni nimi={teema === 'tumma' ? 'aurinko' : 'kuu'} />
          </button>
          <Ilmoitukset />
          <button type="button" className="h-ulos" aria-label="Kirjaudu ulos" onClick={ulos}><Ikoni nimi="ulos" koko={18} /><span>Kirjaudu ulos</span></button>
        </div>
      </div>
      <main>
        {nakyma === 'kalenteri' && <Kalenteri onAvaaAuto={(rek) => { setAvattuAuto(rek); setNakyma('autot') }} />}
        {nakyma === 'autot' && <Autot kayttaja={kayttaja} avaa={avattuAuto} />}
        {nakyma === 'kayttajat' && <Kayttajat />}
        {nakyma === 'oma' && <Oma />}
      </main>
    </div>
  )
}

function Kirjautuminen({ teema, alkuvirhe, onKirjautui }: { teema: string; alkuvirhe: string; onKirjautui: (k: Kayttaja) => void }) {
  const [virhe, setVirhe] = useState(alkuvirhe)
  const [kesken, setKesken] = useState(false)
  const [haaste, setHaaste] = useState<{ arvo: string; email: string } | null>(null)

  const laheta = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { email, salasana, koodi } = Object.fromEntries(new FormData(e.currentTarget))
    setKesken(true)
    setVirhe('')
    try {
      if (haaste) return onKirjautui(await api<Kayttaja>('POST', '/vahvista', { haaste: haaste.arvo, koodi }))
      const vastaus = await api<{ haaste: string }>('POST', '/kirjaudu', { email, salasana })
      setHaaste({ arvo: vastaus.haaste, email: String(email) })
    } catch (err) {
      setVirhe(virheteksti(err))
    }
    setKesken(false)
  }

  return (
    <div className="hallinta h-keskella h-kirjautuminen" data-teema={teema}>
      <form className="h-laatikko" onSubmit={laheta}>
        <img src={img('logo.png')} alt="J Taurén Oy" />
        <h1>Hallinta</h1>
        {haaste ? (
          <>
            <p>Lähetimme 6-numeroisen koodin osoitteeseen <strong>{haaste.email}</strong>. Koodi on voimassa 10 minuuttia. Katso tarvittaessa roskapostista.</p>
            <label key="koodi">Koodi<input name="koodi" className="h-koodi" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus /></label>
          </>
        ) : (
          <>
            <label key="email">Sähköposti<input name="email" type="email" autoComplete="username" required autoFocus /></label>
            <label key="salasana">Salasana<input name="salasana" type="password" autoComplete="current-password" required /></label>
          </>
        )}
        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        <button className="h-nappi" disabled={kesken}>{kesken ? 'Odota…' : haaste ? 'Vahvista koodi' : 'Kirjaudu sisään'}</button>
        {haaste && <button type="button" className="h-nappi h-kevyt" onClick={() => { setHaaste(null); setVirhe('') }}>Aloita alusta</button>}
        <a href="/">Takaisin sivustolle</a>
      </form>
    </div>
  )
}
