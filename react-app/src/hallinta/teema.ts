import { useCallback, useState, useSyncExternalStore } from 'react'

type Teema = 'tumma' | 'vaalea'
const AVAIN = 'hallinta-teema'

// Valinta muistetaan laitekohtaisesti. Oletus on tumma.
export function useTeema() {
  const [teema, setTeema] = useState<Teema>(() => {
    try { return localStorage.getItem(AVAIN) === 'vaalea' ? 'vaalea' : 'tumma' } catch { return 'tumma' }
  })
  const vaihda = () => {
    const uusi = teema === 'tumma' ? 'vaalea' : 'tumma'
    try { localStorage.setItem(AVAIN, uusi) } catch { /* valinta ei säily */ }
    setTeema(uusi)
  }
  return [teema, vaihda] as const
}

const media = window.matchMedia('(max-width: 700px)')

export function useKapea() {
  const tilaa = useCallback((cb: () => void) => { media.addEventListener('change', cb); return () => media.removeEventListener('change', cb) }, [])
  return useSyncExternalStore(tilaa, () => media.matches)
}
