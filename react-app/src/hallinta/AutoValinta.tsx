import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { api, virheteksti, type Auto, type AutoRivi } from './api.ts'
import { suodataAutot } from './apu.ts'
import { useMuuttui } from './tapahtumat.ts'

type Props = { arvo: string | null; onValitse: (rekisterinumero: string | null) => void; onKesken: (kesken: boolean) => void }

// Haettava alasvetolaatikko. Uuden auton voi lisätä samassa, eikä lomakkeen muu sisältö katoa.
export default function AutoValinta({ arvo, onValitse, onKesken }: Props) {
  const id = useId()
  const [autot, setAutot] = useState<Auto[] | null>(null)
  const [haku, setHaku] = useState('')
  const [auki, setAuki] = useState(false)
  const [kohdalla, setKohdalla] = useState(0)
  const [uusi, setUusi] = useState<Auto | null>(null)
  const [virhe, setVirhe] = useState('')
  const [tallentaa, setTallentaa] = useState(false)

  const hae = () => { api<{ autot: AutoRivi[] }>('GET', '/autot').then((v) => setAutot(v.autot), (err) => setVirhe(virheteksti(err))) }
  useEffect(hae, [])
  useMuuttui(hae)

  const osumat = suodataAutot(autot ?? [], haku)
  const valittu = autot?.find((a) => a.rekisterinumero === arvo)

  const valitse = (rekisterinumero: string | null) => {
    onValitse(rekisterinumero)
    setHaku('')
    setAuki(false)
  }
  const avaaUusi = () => {
    setUusi({ rekisterinumero: haku.trim(), tiedot: '' })
    setAuki(false)
    setVirhe('')
    onKesken(true)
  }
  const suljeUusi = () => {
    setUusi(null)
    setVirhe('')
    onKesken(false)
  }
  const tallennaUusi = async () => {
    setTallentaa(true)
    setVirhe('')
    try {
      const auto = await api<Auto>('POST', '/autot', uusi)
      setAutot((v) => [...(v ?? []), auto].sort((a, b) => a.rekisterinumero.localeCompare(b.rekisterinumero, 'fi')))
      suljeUusi()
      valitse(auto.rekisterinumero)
    } catch (err) {
      setVirhe(virheteksti(err))
    }
    setTallentaa(false)
  }

  const nappain = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAuki(true)
      if (auki) setKohdalla((k) => Math.max(0, Math.min(osumat.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter') {
      e.preventDefault() // ei lähetetä koko lomaketta
      if (auki && osumat[kohdalla]) valitse(osumat[kohdalla].rekisterinumero)
    } else if (e.key === 'Escape' && auki) {
      e.preventDefault()
      setAuki(false)
    }
  }

  if (uusi) {
    return (
      <fieldset className="h-levea h-uusi-auto">
        <legend>Uusi auto</legend>
        <label>Rekisterinumero<input className="h-isot" maxLength={20} autoFocus value={uusi.rekisterinumero}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
          onChange={(e) => setUusi({ ...uusi, rekisterinumero: e.target.value })} /></label>
        <label>Auton tiedot<textarea rows={6} maxLength={20000} value={uusi.tiedot} placeholder="Malli, vuosimalli, moottori, huomiot…"
          onChange={(e) => setUusi({ ...uusi, tiedot: e.target.value })} /></label>
        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        <div className="h-toiminnot">
          <button type="button" className="h-nappi h-kevyt" onClick={suljeUusi}>Peruuta auto</button>
          <button type="button" className="h-nappi" disabled={tallentaa} onClick={tallennaUusi}>Tallenna auto</button>
        </div>
      </fieldset>
    )
  }

  return (
    <div className="h-levea h-autovalinta" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setAuki(false); setHaku('') } }}>
      <label htmlFor={id}>Auto</label>
      <div className="h-autokentta">
        <input id={id} role="combobox" aria-expanded={auki} aria-controls={`${id}-lista`} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={auki && osumat[kohdalla] ? `${id}-${kohdalla}` : undefined}
          placeholder={autot ? 'Valitse auto tai hae' : 'Ladataan autoja…'}
          value={auki ? haku : arvo ?? ''}
          onFocus={() => { setAuki(true); setKohdalla(0) }} onClick={() => setAuki(true)} onKeyDown={nappain}
          onChange={(e) => { setHaku(e.target.value); setAuki(true); setKohdalla(0) }} />
        <span aria-hidden="true">▾</span>
      </div>
      {auki && (
        <div className="h-autolista">
          <ul id={`${id}-lista`} role="listbox" aria-label="Autot">
            {osumat.map((a, i) => (
              <li key={a.rekisterinumero} id={`${id}-${i}`} role="option" aria-selected={a.rekisterinumero === arvo} className={i === kohdalla ? 'h-kohdalla' : ''}
                ref={i === kohdalla ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                onMouseDown={(e) => e.preventDefault()} onClick={() => valitse(a.rekisterinumero)}>
                <strong>{a.rekisterinumero}</strong> <span>{a.tiedot.split('\n')[0]}</span>
              </li>
            ))}
          </ul>
          {autot && !osumat.length && <p>{haku ? 'Autoa ei löytynyt.' : 'Autorekisteri on vielä tyhjä.'}</p>}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={avaaUusi}>+ Uusi auto</button>
        </div>
      )}
      {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
      {arvo && !auki && (
        <div className="h-autotiedot">
          {valittu?.tiedot && <p>{valittu.tiedot}</p>}
          <button type="button" className="h-linkki" onClick={() => valitse(null)}>Poista auto varauksesta</button>
        </div>
      )}
    </div>
  )
}
