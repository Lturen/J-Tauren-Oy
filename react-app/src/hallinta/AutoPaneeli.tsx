import { useEffect, useState, type FormEvent } from 'react'
import { api, virheteksti, type Auto, type AutoRivi } from './api.ts'
import { suodataAutot } from './apu.ts'
import Ikoni from './Ikoni.tsx'
import { useMuuttui } from './tapahtumat.ts'

const NAYTETAAN = 5

// Kalenterin vieressä: uuden auton lisäys, pikahaku ja viimeksi muokatut autot
export default function AutoPaneeli({ onAvaa }: { onAvaa: (rekisterinumero: string) => void }) {
  const [autot, setAutot] = useState<AutoRivi[] | null>(null)
  const [haku, setHaku] = useState('')
  const [virhe, setVirhe] = useState('')
  const [viesti, setViesti] = useState('')
  const [kesken, setKesken] = useState(false)

  const hae = () => {
    api<{ autot: AutoRivi[] }>('GET', '/autot').then((v) => setAutot(v.autot.sort((a, b) => b.muokattu.localeCompare(a.muokattu))), (err) => setVirhe(virheteksti(err)))
  }
  useEffect(hae, [])
  useMuuttui(hae)

  const tallenna = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const lomake = e.currentTarget
    setKesken(true)
    setVirhe('')
    setViesti('')
    try {
      const auto = await api<Auto>('POST', '/autot', Object.fromEntries(new FormData(lomake)))
      lomake.reset()
      setViesti(`Auto ${auto.rekisterinumero} tallennettu.`)
      hae()
    } catch (err) {
      setVirhe(virheteksti(err))
    }
    setKesken(false)
  }

  const osumat = suodataAutot(autot ?? [], haku)
  return (
    <aside className="h-paneeli" aria-label="Autot">
      <form className="h-laatikko" onSubmit={tallenna} onReset={() => setVirhe('')}>
        <div className="h-paneeli-yla"><h2>Lisää uusi auto</h2><Ikoni nimi="auto" koko={22} /></div>
        <label>Rekisterinumero<input name="rekisterinumero" className="h-isot" required maxLength={20} autoComplete="off" placeholder="ABC-123" onChange={() => setViesti('')} /></label>
        <label>Auton tiedot<textarea name="tiedot" rows={5} maxLength={20000} placeholder="Malli, vuosimalli, mittarilukema, omistaja, huomiot…" /></label>
        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        {viesti && <p className="h-onnistui" role="status">{viesti}</p>}
        <div className="h-toiminnot">
          <button type="reset" className="h-nappi h-kevyt">Tyhjennä</button>
          <button className="h-nappi" disabled={kesken}>{kesken ? 'Tallennetaan…' : 'Tallenna auto'}</button>
        </div>
      </form>

      <section className="h-laatikko" aria-label="Viimeisimmät autot">
        <div className="h-paneeli-yla"><h2>{haku ? 'Hakutulokset' : 'Viimeisimmät autot'}</h2>{autot && <span className="h-maara">{haku ? osumat.length : autot.length}</span>}</div>
        <div className="h-hakukentta">
          <Ikoni nimi="haku" koko={18} />
          <input type="search" aria-label="Pikahaku" placeholder="Hae esim. ABC-123" value={haku} onChange={(e) => setHaku(e.target.value)} />
        </div>
        {autot && !osumat.length && <p>{haku ? 'Autoa ei löytynyt.' : 'Ei vielä autoja.'}</p>}
        <ul className="h-pikalista">
          {osumat.slice(0, NAYTETAAN).map((a) => (
            <li key={a.rekisterinumero}>
              <button type="button" onClick={() => onAvaa(a.rekisterinumero)}>
                <span><strong className="h-rek">{a.rekisterinumero}</strong><span className="h-himmea">{a.tiedot.split('\n')[0]}</span></span>
                <Ikoni nimi="oikea" koko={18} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}
