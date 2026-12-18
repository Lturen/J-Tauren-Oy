import { useCallback, useEffect, useState } from 'react'
import { haeKalenteri, virheteksti, type Huoltoaika, type KalenteriVastaus, type Muistiinpano } from './api.ts'
import { TILAT, paivaKentta, siirraPaivia as siirra } from './apu.ts'
import Ikoni from './Ikoni.tsx'
import type { Muokattava } from './Merkinta.tsx'
import { useMuuttui } from './tapahtumat.ts'

type Props = { paiva: Date; versio: number; onPaiva: (d: Date) => void; onAvaa: (m: Muokattava) => void }

const maanantai = (d: Date) => siirra(d, -((d.getDay() + 6) % 7))
const sama = (a: Date, b: Date) => paivaKentta(a) === paivaKentta(b)
const muoto = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('fi-FI', o)
// Yhdessä muotoiltuna viikonpäivä taipuisi: "perjantaina 18.12."
const pitka = (d: Date) => `${muoto(d, { weekday: 'long' })} ${muoto(d, { day: 'numeric', month: 'numeric' })}`
const klo = (d: Date) => d.toLocaleTimeString('fi-FI', { hour: 'numeric', minute: '2-digit' })

// Puhelimen päivänäkymä: viikon päivät ylhäällä ja valitun päivän työt listana
export default function Paivalista({ paiva, versio, onPaiva, onAvaa }: Props) {
  const [tiedot, setTiedot] = useState<KalenteriVastaus | null>(null)
  const [virhe, setVirhe] = useState('')
  const [nyt, setNyt] = useState(() => new Date())
  const ma = maanantai(paiva)
  const viikko = ma.getTime()

  const hae = useCallback(() => {
    let voimassa = true
    const alku = new Date(viikko)
    // Viikon lisäksi seuraava maanantai, jotta sunnuntainakin näkyy huominen
    haeKalenteri(alku, siirra(alku, 8)).then(
      (v) => { if (voimassa) { setTiedot(v); setVirhe('') } },
      (err) => { if (voimassa) setVirhe(virheteksti(err)) },
    )
    return () => { voimassa = false }
  }, [viikko])
  useEffect(hae, [hae, versio])
  useMuuttui(hae)
  useEffect(() => {
    const ajastin = setInterval(() => setNyt(new Date()), 60_000)
    return () => clearInterval(ajastin)
  }, [])

  const huollot = (d: Date) => (tiedot?.huoltoajat ?? []).filter((h) => new Date(h.alku) < siirra(d, 1) && new Date(h.loppu) > d)
    .sort((a, b) => Number(b.kokoPaiva) - Number(a.kokoPaiva)) // keikat ilman kellonaikaa ensin
  const muistiot = (d: Date) => (tiedot?.muistiinpanot ?? []).filter((m) => m.paiva === paivaKentta(d))

  const su = siirra(ma, 6)
  const seuraava = siirra(paiva, 1)
  const tanaan = sama(paiva, nyt)
  const paivanHuollot = huollot(paiva)
  const viivanPaikka = tanaan ? paivanHuollot.findIndex((h) => !h.kokoPaiva && new Date(h.alku) > nyt) : -1
  const viiva = (
    <div className="h-nyt" key="nyt"><i /><span>{klo(nyt)}</span><b /></div>
  )

  return (
    <>
      <div className="h-viikko-yla">
        <button type="button" className="h-ikoninappi" aria-label="Edellinen viikko" onClick={() => onPaiva(siirra(paiva, -7))}><Ikoni nimi="vasen" /></button>
        <h1>{muoto(ma, { day: 'numeric', ...(ma.getMonth() !== su.getMonth() && { month: 'numeric' }) }).replace(/\.?$/, '.')} – {muoto(su, { day: 'numeric', month: 'numeric', year: 'numeric' })}</h1>
        <button type="button" className="h-ikoninappi" aria-label="Seuraava viikko" onClick={() => onPaiva(siirra(paiva, 7))}><Ikoni nimi="oikea" /></button>
      </div>
      <div className="h-viikko" role="group" aria-label="Viikonpäivät">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const d = siirra(ma, i)
          const maara = huollot(d).length + muistiot(d).length
          return (
            <button key={i} type="button" aria-pressed={sama(d, paiva)} className={sama(d, nyt) ? 'h-tanaan' : ''} onClick={() => onPaiva(d)}
              aria-label={`${pitka(d)}${maara ? `, merkintöjä ${maara}` : ''}`}>
              <span>{muoto(d, { weekday: 'short' })}</span>
              <strong>{d.getDate()}</strong>
              <i className={maara ? 'h-on' : ''} />
            </button>
          )
        })}
      </div>
      {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
      <div className="h-laatikko h-paivakortti">
        <div className="h-paivakortti-yla">
          <h2>{pitka(paiva)}</h2>
          {tanaan ? <span>Tänään</span> : <button type="button" className="h-linkki" onClick={() => onPaiva(siirra(nyt, 0))}>Tänään</button>}
        </div>
        {muistiot(paiva).map((m) => <Muistio key={m.id} m={m} onAvaa={onAvaa} />)}
        {paivanHuollot.map((h, i) => [i === viivanPaikka && viiva, <Huolto key={h.id} h={h} onAvaa={onAvaa} />])}
        {tanaan && viivanPaikka === -1 && paivanHuollot.some((h) => !h.kokoPaiva) && viiva}
        {tiedot && !paivanHuollot.length && <p>Ei varauksia.</p>}
        {!tiedot && !virhe && <p>Ladataan…</p>}
        {(huollot(seuraava).length > 0 || muistiot(seuraava).length > 0) && (
          <div className="h-seuraava">
            <h3>{tanaan ? 'Huomenna' : 'Seuraava päivä'} · {muoto(seuraava, { weekday: 'short', day: 'numeric', month: 'numeric' })}</h3>
            {muistiot(seuraava).map((m) => <Muistio key={m.id} m={m} onAvaa={onAvaa} />)}
            {huollot(seuraava).map((h) => <Huolto key={h.id} h={h} onAvaa={onAvaa} />)}
          </div>
        )}
      </div>
    </>
  )
}

function Muistio({ m, onAvaa }: { m: Muistiinpano; onAvaa: Props['onAvaa'] }) {
  return (
    <button type="button" className="h-kortti h-muistio h-muistiinpano" onClick={() => onAvaa({ tyyppi: 'muistiinpano', muistiinpano: m })}>
      <Ikoni nimi="muistio" koko={18} /><span>{m.otsikko}</span>
    </button>
  )
}

function Huolto({ h, onAvaa }: { h: Huoltoaika; onAvaa: Props['onAvaa'] }) {
  const [alku, loppu] = [new Date(h.alku), new Date(h.loppu)]
  const lyhyt = (d: Date) => muoto(d, { day: 'numeric', month: 'numeric' })
  const pvm = (d: Date) => (sama(alku, loppu) ? '' : `${lyhyt(d)} `)
  const viimeinen = siirra(loppu, -1)
  const aika = h.kokoPaiva
    ? `Ei kellonaikaa${sama(alku, viimeinen) ? '' : ` ${lyhyt(alku)}–${lyhyt(viimeinen)}`}`
    : `${pvm(alku)}${klo(alku)}–${pvm(loppu)}${klo(loppu)}`
  return (
    <button type="button" className={`h-kortti h-tila-${h.tila}`} onClick={() => onAvaa({ tyyppi: 'huolto', huolto: h })}>
      <span className="h-kortti-yla"><span>{aika}</span><span>{TILAT[h.tila]}</span></span>
      <strong>{[h.rekisterinumero, h.tyo].filter(Boolean).join(' · ')}</strong>
      <span className="h-himmea">{[h.asiakas, h.puhelin].filter(Boolean).join(' · ')}</span>
    </button>
  )
}
