import { useEffect, useRef } from 'react'
import { API_URL } from '../data.js'
import { api } from './api.ts'

export type Muutos = { uusiHuolto?: { nimi: string; alku: string; kokoPaiva: boolean }; oma: boolean }

const MUUTTUI = 'hallinta:muuttui'
const HILJAISUUS_MS = 60_000 // palvelimen syke tulee 25 s välein
const UUSI_YRITYS_MS = 10_000

// Pitää yhteyden palvelimeen auki ja kertoo muutoksista näkymille
export function useTapahtumat(onMuutos: (m: Muutos) => void) {
  const kasittelija = useRef(onMuutos)
  useEffect(() => { kasittelija.current = onMuutos })

  useEffect(() => {
    let yhteys: EventSource
    let viimeksi = 0
    let avattuEnnen = false
    const muuttui = () => window.dispatchEvent(new Event(MUUTTUI))

    const avaa = () => {
      yhteys?.close()
      viimeksi = Date.now()
      yhteys = new EventSource(`${API_URL}/api/hallinta/tapahtumat`, { withCredentials: true })
      yhteys.addEventListener('open', () => {
        viimeksi = Date.now()
        if (avattuEnnen) muuttui() // katkon aikana on voinut tulla muutoksia
        avattuEnnen = true
      })
      yhteys.addEventListener('syke', () => { viimeksi = Date.now() })
      yhteys.addEventListener('muutos', (e) => {
        viimeksi = Date.now()
        muuttui()
        kasittelija.current(JSON.parse(e.data))
      })
    }
    // Selain yhdistää itse uudelleen, paitsi jos palvelin hylkäsi yhteyden tai verkko katkesi huomaamatta
    const tarkista = () => {
      if (yhteys.readyState === EventSource.CLOSED) {
        api('GET', '/mina').catch(() => {}) // päättynyt istunto vie kirjautumiseen
        avaa()
      } else if (Date.now() - viimeksi > HILJAISUUS_MS) avaa()
    }
    const nakyviin = () => { if (!document.hidden) tarkista() }

    avaa()
    const ajastin = setInterval(tarkista, UUSI_YRITYS_MS)
    document.addEventListener('visibilitychange', nakyviin)
    return () => {
      clearInterval(ajastin)
      document.removeEventListener('visibilitychange', nakyviin)
      yhteys.close()
    }
  }, [])
}

// Näkymä hakee tietonsa uudelleen, kun jotain on muuttunut
export function useMuuttui(hae: () => void) {
  const viimeisin = useRef(hae)
  useEffect(() => { viimeisin.current = hae })
  useEffect(() => {
    const kuuntelija = () => viimeisin.current()
    window.addEventListener(MUUTTUI, kuuntelija)
    return () => window.removeEventListener(MUUTTUI, kuuntelija)
  }, [])
}
