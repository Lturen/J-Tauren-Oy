import { useEffect, useState } from 'react'
import * as aani from './aani.ts'
import Ikoni from './Ikoni.tsx'
import { useTapahtumat } from './tapahtumat.ts'

type Ilmoitus = { id: number; teksti: string }
let seuraava = 1

const aika = (iso: string, kokoPaiva: boolean) => {
  const d = new Date(iso)
  const pvm = d.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' })
  return kokoPaiva ? pvm : `${pvm} klo ${d.toLocaleTimeString('fi-FI', { hour: 'numeric', minute: '2-digit' })}`
}

// Kellopainike ja ilmoitukset muiden lisäämistä huoltoajoista
export default function Ilmoitukset() {
  const [ilmoitukset, setIlmoitukset] = useState<Ilmoitus[]>([])
  const [paalla, setPaalla] = useState(aani.onPaalla)
  const [sallittu, setSallittu] = useState(true)

  useEffect(() => aani.valmistele(setSallittu), [])

  useTapahtumat(({ uusiHuolto, oma }) => {
    if (!uusiHuolto || oma) return
    const uusi = { id: seuraava++, teksti: `${uusiHuolto.nimi} lisäsi ${uusiHuolto.kokoPaiva ? 'keikan' : 'huoltoajan'}: ${aika(uusiHuolto.alku, uusiHuolto.kokoPaiva)}` }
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
      <button type="button" className="h-ikoninappi" aria-pressed={paalla} aria-label="Ääni uusista huoltoajoista" title={paalla ? 'Ääni on päällä' : 'Ääni on pois'} onClick={vaihda}>
        <Ikoni nimi={paalla ? 'kello' : 'kello-pois'} />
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
