import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, virheteksti, type Huoltoaika, type Muistiinpano, type Tila } from './api.ts'
import AutoValinta from './AutoValinta.tsx'
import { TILAT, aikaKentta, paivaKentta, siirraPaivia, tallennaHuolto } from './apu.ts'

export type Muokattava =
  | { tyyppi: 'uusi'; alku: Date; loppu: Date; kokoPaiva: boolean }
  | { tyyppi: 'huolto'; huolto: Huoltoaika }
  | { tyyppi: 'muistiinpano'; muistiinpano: Muistiinpano }

type Props = { kohde: Muokattava; onSulje: () => void; onValmis: (pvm?: Date) => void }

export default function Merkinta({ kohde, onSulje, onValmis }: Props) {
  const dialogi = useRef<HTMLDialogElement>(null)
  const [laji, setLaji] = useState<'huolto' | 'muistiinpano'>(kohde.tyyppi === 'muistiinpano' ? 'muistiinpano' : 'huolto')
  const [virhe, setVirhe] = useState('')
  const [auto, setAuto] = useState(kohde.tyyppi === 'huolto' ? kohde.huolto.rekisterinumero : null)
  const [autoKesken, setAutoKesken] = useState(false)
  const [kesken, setKesken] = useState(false)

  useEffect(() => {
    const d = dialogi.current
    d?.showModal()
    return () => d?.close()
  }, [])

  const uusi = kohde.tyyppi === 'uusi'
  const h = kohde.tyyppi === 'huolto' ? kohde.huolto : undefined
  const m = kohde.tyyppi === 'muistiinpano' ? kohde.muistiinpano : undefined
  const alku = kohde.tyyppi === 'uusi' ? kohde.alku : new Date(h?.alku ?? `${m!.paiva}T08:00`)
  const loppu = kohde.tyyppi === 'uusi' ? kohde.loppu : new Date(h?.loppu ?? alku)
  const [kokoPaiva, setKokoPaiva] = useState(kohde.tyyppi === 'uusi' ? kohde.kokoPaiva : !!h?.kokoPaiva)
  // Keikan loppu on viimeistä päivää seuraava keskiyö, mutta lomakkeella näytetään viimeinen päivä
  const loppupaiva = paivaKentta(h?.kokoPaiva ? siirraPaivia(loppu, -1) : loppu)
  const luoja = h?.luoja ?? m?.luoja

  const suorita = async (tyo: () => Promise<Date | undefined | false>) => {
    setKesken(true)
    setVirhe('')
    try {
      const tulos = await tyo()
      if (tulos !== false) return onValmis(tulos)
    } catch (err) {
      setVirhe(virheteksti(err))
    }
    setKesken(false)
  }

  const tallenna = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    suorita(async () => {
      const pvm = new Date(`${f.paiva}T12:00`)
      if (laji === 'muistiinpano') {
        const data = { paiva: f.paiva, otsikko: f.otsikko, teksti: f.teksti }
        await api(m ? 'PUT' : 'POST', m ? `/muistiinpanot/${m.id}` : '/muistiinpanot', data)
        return pvm
      }
      if (autoKesken) throw new Error('Tallenna tai peruuta ensin uusi auto.')
      const a = new Date(`${f.paiva}T${kokoPaiva ? '00:00' : f.alku}`)
      const l = kokoPaiva ? siirraPaivia(new Date(`${f.loppupaiva}T00:00`), 1) : new Date(`${f.loppupaiva}T${f.loppu}`)
      if (l <= a) throw new Error(kokoPaiva ? 'Viimeinen päivä ei voi olla ennen alkupäivää.' : 'Loppuajan pitää olla alkuajan jälkeen.')
      const ok = await tallennaHuolto({
        alku: a.toISOString(), loppu: l.toISOString(), kokoPaiva, asiakas: f.asiakas, puhelin: f.puhelin,
        rekisterinumero: auto, tyo: f.tyo, lisatiedot: f.lisatiedot, tila: f.tila as Tila,
      }, h?.id)
      return ok && pvm
    })
  }

  const poista = () => {
    if (!window.confirm(`Poistetaanko ${h ? `${h.kokoPaiva ? 'keikka' : 'huoltoaika'} (${h.asiakas})` : `muistiinpano "${m?.otsikko}"`} pysyvästi?`)) return
    suorita(async () => {
      await api('DELETE', h ? `/huoltoajat/${h.id}` : `/muistiinpanot/${m!.id}`)
      return undefined
    })
  }

  const otsikko = uusi ? 'Uusi merkintä' : h ? (h.kokoPaiva ? 'Keikka' : 'Huoltoaika') : 'Muistiinpano'

  return (
    <dialog ref={dialogi} className="h-dialogi" aria-labelledby="h-dialogi-otsikko" onCancel={(e) => { e.preventDefault(); onSulje() }}>
      <form onSubmit={tallenna}>
        <div className="h-dialogi-yla">
          <h2 id="h-dialogi-otsikko">{otsikko}</h2>
          <button type="button" className="h-sulje" aria-label="Sulje" onClick={onSulje}>×</button>
        </div>

        {uusi && (
          <div className="h-valinta" role="group" aria-label="Merkinnän laji">
            <button type="button" aria-pressed={laji === 'huolto'} onClick={() => setLaji('huolto')}>Huoltoaika</button>
            <button type="button" aria-pressed={laji === 'muistiinpano'} onClick={() => setLaji('muistiinpano')}>Muistiinpano</button>
          </div>
        )}

        {laji === 'huolto' ? (
          <div className="h-kentat" key="huolto">
            <label className="h-levea h-ruutu"><input type="checkbox" checked={kokoPaiva} onChange={(e) => setKokoPaiva(e.target.checked)} />Ei kellonaikaa (keikka)</label>
            <label>Alkaa<input name="paiva" type="date" required defaultValue={paivaKentta(alku)}
              onChange={(e) => {
                // Loppupäivä seuraa alkupäivää, jottei sitä tarvitse vaihtaa erikseen
                const l = e.currentTarget.form!.elements.namedItem('loppupaiva') as HTMLInputElement
                if (l.value < e.currentTarget.value || paivaKentta(alku) === loppupaiva) l.value = e.currentTarget.value
              }} /></label>
            {!kokoPaiva && <label>Klo<input name="alku" type="time" required defaultValue={h?.kokoPaiva ? '08:00' : aikaKentta(alku)} /></label>}
            <label>Päättyy<input name="loppupaiva" type="date" required defaultValue={loppupaiva} /></label>
            {!kokoPaiva && <label>Klo<input name="loppu" type="time" required defaultValue={h?.kokoPaiva ? '09:00' : aikaKentta(loppu)} /></label>}
            <label className="h-levea">Työ<input name="tyo" required maxLength={200} defaultValue={h?.tyo} placeholder="esim. määräaikaishuolto" /></label>
            <label>Asiakas<input name="asiakas" required maxLength={100} defaultValue={h?.asiakas} /></label>
            <label>Puhelin<input name="puhelin" type="tel" maxLength={30} defaultValue={h?.puhelin ?? ''} /></label>
            <AutoValinta arvo={auto} onValitse={setAuto} onKesken={setAutoKesken} />
            <label className="h-levea">Lisätiedot<textarea name="lisatiedot" rows={3} maxLength={5000} defaultValue={h?.lisatiedot ?? ''} /></label>
            <label className="h-levea">Tila
              <select name="tila" defaultValue={h?.tila ?? 'VARATTU'}>
                {Object.entries(TILAT).map(([arvo, nimi]) => <option key={arvo} value={arvo}>{nimi}</option>)}
              </select>
            </label>
          </div>
        ) : (
          <div className="h-kentat" key="muistiinpano">
            <label className="h-levea">Päivä<input name="paiva" type="date" required defaultValue={paivaKentta(alku)} /></label>
            <label className="h-levea">Otsikko<input name="otsikko" required maxLength={200} defaultValue={m?.otsikko} /></label>
            <label className="h-levea">Teksti<textarea name="teksti" rows={5} maxLength={5000} defaultValue={m?.teksti ?? ''} /></label>
          </div>
        )}

        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        {luoja && <p className="h-luoja">Lisännyt {luoja.nimi}</p>}
        <div className="h-toiminnot">
          {!uusi && <button type="button" className="h-nappi h-vaara" disabled={kesken} onClick={poista}>Poista</button>}
          <button type="button" className="h-nappi h-kevyt" onClick={onSulje}>Peruuta</button>
          <button className="h-nappi" disabled={kesken}>{kesken ? 'Tallennetaan…' : 'Tallenna'}</button>
        </div>
      </form>
    </dialog>
  )
}
