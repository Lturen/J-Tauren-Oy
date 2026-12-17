import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, autoPolku, liiteUrl, virheteksti, type Auto, type AutoRivi, type AutoTiedot, type Kayttaja, type Levytila, type Liite } from './api.ts'
import { TILAT, koko, suodataAutot, valmisteleLiite } from './apu.ts'
import { useMuuttui } from './tapahtumat.ts'

const pvm = (iso: string) => new Date(iso).toLocaleDateString('fi-FI')

export default function Autot({ kayttaja, avaa }: { kayttaja: Kayttaja; avaa: string | null }) {
  const [lista, setLista] = useState<{ autot: AutoRivi[]; tila: Levytila } | null>(null)
  const [haku, setHaku] = useState('')
  const [virhe, setVirhe] = useState('')
  // null = lista, '' = uusi auto, muuten avatun auton rekisterinumero
  const [avattu, setAvattu] = useState<string | null>(avaa)

  const haeLista = useCallback(() => {
    if (avattu !== null) return
    api<{ autot: AutoRivi[]; tila: Levytila }>('GET', '/autot').then((v) => { setLista(v); setVirhe('') }, (err) => setVirhe(virheteksti(err)))
  }, [avattu])
  useEffect(haeLista, [haeLista])
  useMuuttui(haeLista)

  if (avattu !== null) return <AutoSivu rek={avattu} kayttaja={kayttaja} onAvaa={setAvattu} onSulje={() => setAvattu(null)} />

  const osumat = suodataAutot(lista?.autot ?? [], haku)
  return (
    <section className="h-sivu">
      <div className="h-ylarivi">
        <h1>Autot</h1>
        <button type="button" className="h-nappi" onClick={() => setAvattu('')}>+ Lisää auto</button>
      </div>
      <label>Hae autoa<input type="search" value={haku} placeholder="Rekisterinumero tai tieto" onChange={(e) => setHaku(e.target.value)} /></label>
      {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
      {!lista ? !virhe && <p>Ladataan…</p> : !osumat.length ? <p>{haku ? 'Autoa ei löytynyt.' : 'Ei vielä autoja. Lisää ensimmäinen painikkeesta.'}</p> : (
        <ul className="h-autot">
          {osumat.map((a) => (
            <li key={a.rekisterinumero}>
              <button type="button" onClick={() => setAvattu(a.rekisterinumero)}>
                <strong className="h-rek">{a.rekisterinumero}</strong>
                <span className="h-autot-tieto">{a.tiedot.split('\n')[0]}</span>
                <span className="h-autot-maarat">Huollot: {a._count.huoltoajat} · Liitteet: {a._count.liitteet}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista && <p className="h-luoja">Liitteet vievät {koko(lista.tila.kaytetty)}. Tilaa jäljellä {koko(lista.tila.vapaana)}.</p>}
    </section>
  )
}

type SivuProps = { rek: string; kayttaja: Kayttaja; onAvaa: (rek: string) => void; onSulje: () => void }

function AutoSivu({ rek, kayttaja, onAvaa, onSulje }: SivuProps) {
  const uusi = rek === ''
  const [auto, setAuto] = useState<AutoTiedot | null>(null)
  const [virhe, setVirhe] = useState('')
  const [viesti, setViesti] = useState('')
  const [kesken, setKesken] = useState(false)
  const [muutettu, setMuutettu] = useState(false)

  const hae = useCallback(async () => {
    if (!rek) return
    try {
      setAuto(await api<AutoTiedot>('GET', autoPolku(rek)))
    } catch (err) {
      setVirhe(virheteksti(err))
    }
  }, [rek])
  useEffect(() => { hae() }, [hae])
  useMuuttui(hae)

  const tallenna = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setKesken(true)
    setVirhe('')
    setViesti('')
    try {
      const tallennettu = await api<Auto>(uusi ? 'POST' : 'PUT', uusi ? '/autot' : autoPolku(rek), data)
      setMuutettu(false)
      setViesti('Tallennettu.')
      onAvaa(tallennettu.rekisterinumero)
    } catch (err) {
      setVirhe(virheteksti(err))
    }
    setKesken(false)
  }

  const poista = async () => {
    const liitteet = auto?.liitteet.length ? ` Myös sen liitteet (${auto.liitteet.length}) poistetaan.` : ''
    if (!window.confirm(`Poistetaanko auto ${rek} pysyvästi?${liitteet}`)) return
    try {
      await api('DELETE', autoPolku(rek))
      onSulje()
    } catch (err) {
      setVirhe(virheteksti(err))
    }
  }

  const takaisin = () => {
    if (!muutettu || window.confirm('Muutoksia ei ole tallennettu. Poistutaanko silti?')) onSulje()
  }

  return (
    <section className="h-sivu">
      <button type="button" className="h-linkki" onClick={takaisin}>← Kaikki autot</button>
      {!uusi && !auto ? (virhe ? <p className="h-virhe" role="alert">{virhe}</p> : <p>Ladataan…</p>) : (
        <>
          <form className="h-laatikko" onSubmit={tallenna} onChange={() => { setMuutettu(true); setViesti('') }}>
            <h1>{uusi ? 'Uusi auto' : rek}</h1>
            <label>Rekisterinumero<input key={rek} name="rekisterinumero" className="h-isot" required maxLength={20} autoFocus={uusi} autoComplete="off" defaultValue={rek} /></label>
            <label>Auton tiedot
              <textarea name="tiedot" rows={14} maxLength={20000} defaultValue={auto?.tiedot} placeholder="Malli, vuosimalli, moottori, osanumerot, huomiot…" />
            </label>
            {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
            {viesti && <p className="h-onnistui" role="status">{viesti}</p>}
            <div className="h-toiminnot">
              {!uusi && kayttaja.rooli === 'SUPERADMIN' && <button type="button" className="h-nappi h-vaara" onClick={poista}>Poista auto</button>}
              <button className="h-nappi" disabled={kesken}>{kesken ? 'Tallennetaan…' : 'Tallenna'}</button>
            </div>
            {uusi && <p className="h-luoja">Kuvat ja PDF-tiedostot voit lisätä, kun auto on tallennettu.</p>}
          </form>
          {auto && <Liitteet auto={auto} kayttaja={kayttaja} onMuuttui={hae} />}
          {auto && (
            <div className="h-laatikko">
              <h2>Huollot</h2>
              {!auto.huoltoajat.length ? <p>Ei huoltoja.</p> : (
                <ul className="h-huollot">
                  {auto.huoltoajat.map((h) => (
                    <li key={h.id}>
                      <strong>{pvm(h.alku)} · {h.tyo}</strong>
                      <span>{h.asiakas} · {TILAT[h.tila]}</span>
                      {h.lisatiedot && <p>{h.lisatiedot}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Liitteet({ auto, kayttaja, onMuuttui }: { auto: AutoTiedot; kayttaja: Kayttaja; onMuuttui: () => Promise<void> }) {
  const [virheet, setVirheet] = useState<string[]>([])
  const [eteneminen, setEteneminen] = useState('')

  const lisaa = async (e: ChangeEvent<HTMLInputElement>) => {
    const kentta = e.currentTarget
    const tiedostot = [...(kentta.files ?? [])]
    const epaonnistuneet: string[] = []
    setVirheet([])
    for (const [i, tiedosto] of tiedostot.entries()) {
      setEteneminen(`Lähetetään ${i + 1}/${tiedostot.length}…`)
      try {
        const data = new FormData()
        data.set('tiedosto', await valmisteleLiite(tiedosto))
        await api('POST', `${autoPolku(auto.rekisterinumero)}/liitteet`, data)
      } catch (err) {
        epaonnistuneet.push(`${tiedosto.name}: ${virheteksti(err)}`)
      }
    }
    kentta.value = ''
    setVirheet(epaonnistuneet)
    await onMuuttui()
    setEteneminen('')
  }

  const poista = async (l: Liite) => {
    if (!window.confirm(`Poistetaanko liite ${l.nimi} pysyvästi?`)) return
    setVirheet([])
    try {
      await api('DELETE', `/liitteet/${l.id}`)
    } catch (err) {
      setVirheet([virheteksti(err)])
    }
    await onMuuttui()
  }

  return (
    <div className="h-laatikko">
      <div className="h-ylarivi">
        <h2>Kuvat ja tiedostot</h2>
        <label className={`h-nappi h-tiedosto ${eteneminen ? 'h-kesken' : ''}`}>
          {eteneminen || '+ Lisää liite'}
          <input type="file" accept="image/*,application/pdf" multiple disabled={!!eteneminen} onChange={lisaa} />
        </label>
      </div>
      {virheet.map((v) => <p key={v} className="h-virhe" role="alert">{v}</p>)}
      {!auto.liitteet.length ? <p>Ei liitteitä. Voit lisätä kuvia ja PDF-tiedostoja, enintään 10 Mt kukin.</p> : (
        <ul className="h-liitteet">
          {auto.liitteet.map((l) => (
            <li key={l.id}>
              <a href={liiteUrl(l.id)} target="_blank" rel="noreferrer">
                {l.tyyppi === 'application/pdf' ? <span className="h-pdf" aria-hidden="true">PDF</span> : <img src={liiteUrl(l.id)} alt="" loading="lazy" />}
                <span className="h-liitenimi">{l.nimi}</span>
              </a>
              <span className="h-luoja">{pvm(l.luotu)} · {koko(l.koko)}{l.luoja && ` · ${l.luoja.nimi}`}</span>
              {(kayttaja.rooli === 'SUPERADMIN' || kayttaja.id === l.luojaId) && (
                <button type="button" className="h-linkki h-linkki-vaara" aria-label={`Poista ${l.nimi}`} onClick={() => poista(l)}>Poista</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
