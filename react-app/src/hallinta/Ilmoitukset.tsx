import { useEffect, useState } from 'react'
import * as aani from './aani.ts'
import { useTapahtumat } from './tapahtumat.ts'

type Ilmoitus = { id: number; teksti: string }
let seuraava = 1

const aika = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' })} klo ${d.toLocaleTimeString('fi-FI', { hour: 'numeric', minute: '2-digit' })}`
}

// Kellopainike ja ilmoitukset muiden lisäämistä huoltoajoista
export default function Ilmoitukset() {
  const [ilmoitukset, setIlmoitukset] = useState<Ilmoitus[]>([])
  const [paalla, setPaalla] = useState(aani.onPaalla)
  const [sallittu, setSallittu] = useState(true)

  useEffect(() => aani.valmistele(setSallittu), [])

  useTapahtumat(({ uusiHuolto, oma }) => {
    if (!uusiHuolto || oma) return
    const uusi = { id: seuraava++, teksti: `${uusiHuolto.nimi} lisäsi huoltoajan: ${aika(uusiHuolto.alku)}` }
    setIlmoitukset((v) => [...v, uusi].slice(-3))
    if (paalla) aani.kilahda()
  })

  const vaihda = () => {
    aani.aseta(!paalla)
    setPaalla(!paalla)
    if (!paalla) aani.kilahda() // näyte, kun ääni laitetaan päälle
  }

  return (
    <>
      <button type="button" className="h-kello" aria-pressed={paalla} aria-label="Ääni uusista huoltoajoista" title={paalla ? 'Ääni on päällä' : 'Ääni on pois'} onClick={vaihda}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0" />
          {!paalla && <path d="M3 3l18 18" />}
        </svg>
      </button>
      <div className="h-ilmoitukset" role="status">
        {paalla && !sallittu && <p className="h-vihje">Napauta sivua kerran, niin ääni uusista huoltoajoista kuuluu.</p>}
        {ilmoitukset.map(({ id, teksti }) => (
          <p key={id}>{teksti}<button type="button" aria-label="Sulje ilmoitus" onClick={() => setIlmoitukset((v) => v.filter((i) => i.id !== id))}>✕</button></p>
        ))}
      </div>
    </>
  )
}
